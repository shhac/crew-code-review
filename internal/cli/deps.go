package cli

import (
	"context"
	"fmt"

	"github.com/spf13/cobra"

	"github.com/shhac/crew-code-review/internal/config"
	"github.com/shhac/crew-code-review/internal/discover"
	"github.com/shhac/crew-code-review/internal/doctor"
	"github.com/shhac/crew-code-review/internal/pricing"
	"github.com/shhac/crew-code-review/internal/review"
	"github.com/shhac/crew-code-review/internal/scheduler"
	"github.com/shhac/crew-code-review/internal/store"
	"github.com/shhac/crew-code-review/internal/usage"
)

// withStore opens the store, runs fn, and closes it: the session helper
// every store-touching command wraps its RunE in.
func withStore(fn func(store.Store) error) error {
	s, err := openStore(config.Read())
	if err != nil {
		return err
	}
	defer func() { _ = s.Close() }()
	return fn(s)
}

// withPR is withStore for a command whose arguments are one PR. The arguments
// are checked first, so a typo is reported without touching the store.
func withPR(fn func(ctx context.Context, s store.Store, repo string, number int) error) func(*cobra.Command, []string) error {
	return func(cmd *cobra.Command, args []string) error {
		repo, number, err := parseRepoNumber(args)
		if err != nil {
			return err
		}
		return withStore(func(s store.Store) error { return fn(cmd.Context(), s, repo, number) })
	}
}

// reportConfigProblems surfaces every statically detectable misconfiguration
// through the caller's warning channel.
//
// A preflight step callers invoke, not something buildScheduler does on the
// way past. Emitting diagnostics from a constructor made "build a scheduler"
// mean "build a scheduler and also run half of doctor", which serve then did
// twice: once here and once through its own doctor.Run at boot.
func reportConfigProblems(cfg config.Config, warnf func(notice, hint string)) {
	for _, problem := range doctor.ConfigProblems(cfg) {
		warnf(problem, "crew-code-review doctor")
	}
}

// fetchUsage is the real per-engine usage probe, as usage.Cache.Lazy wants it.
func fetchUsage(ctx context.Context, cfg config.Config) func(string) (usage.Snapshot, error) {
	return func(engine string) (usage.Snapshot, error) {
		return usage.Fetch(ctx, usage.SourceFor(cfg.Review, engine))
	}
}

// resolveGHUser is the account reviews are posted as: gh_user when set, else
// whoever the gh CLI is logged in as. Failing to learn it is a warning rather
// than an error, because reviews still run; only the self-review rule goes
// quiet, so the warning has to say so.
func resolveGHUser(ctx context.Context, cfg config.Config, warnf func(notice, hint string)) string {
	if cfg.GHUser != "" {
		return cfg.GHUser
	}
	u, err := discover.CurrentUser(ctx)
	if err != nil {
		warnf(fmt.Sprintf("could not resolve gh user (%v); self-review rule will not fire", err),
			"set gh_user in config, or authenticate the gh CLI")
		return ""
	}
	return u
}

// buildScheduler is the scheduler both `run` and the daemon use.
func buildScheduler(ctx context.Context, cfgFn func() config.Config, s store.Store, prices *pricing.Cache, logs logSinks, warnf func(notice, hint string), usageFn scheduler.UsageFn, statusPath string) (*scheduler.Scheduler, error) {
	deps, err := schedulerDeps(ctx, cfgFn, s, prices, logs, warnf, usageFn, statusPath)
	if err != nil {
		return nil, err
	}
	return scheduler.New(deps), nil
}

// schedulerDeps wires the discoverer and resolved gh user around an
// already-open store. Config flows through the getter so cadence, dials, and
// codex settings reload live (the engine itself is rebuilt per review); the
// engine name is validated up front so a typo still fails at boot. logf is
// the scheduler log sink: plain stderr for one-shot runs; serve tees it into the
// dashboard's log ring. warnf carries agent-actionable warnings: one-shot
// runs route it to output.WriteNotice so stderr stays structured; serve folds
// it into the daemon log (and thus the dashboard's log ring). usageFn feeds
// the usage-floor hold; nil bypasses the floor entirely, which only
// `run --ignore-usage-floor` asks for. statusPath is where each sweep records
// its per-repo outcome; only the daemon passes one, so a one-shot run beside
// it cannot overwrite the daemon's record.
//
// prices comes from the caller because a Cache only reads the disk when it is
// opened: the daemon has to hand over the one it keeps refreshing, or reviews
// are priced at boot-time rates for as long as it runs. Nothing here fetches
// it, so recording an outcome never waits on the network, and an empty cache
// simply records no estimate.
func schedulerDeps(ctx context.Context, cfgFn func() config.Config, s store.Store, prices *pricing.Cache, logs logSinks, warnf func(notice, hint string), usageFn scheduler.UsageFn, statusPath string) (scheduler.Deps, error) {
	cfg := cfgFn()
	// Every engine a group or override can route to, not just the configured
	// one: an engine is now chosen per candidate, so a typo in a rarely-used
	// group must fail at boot rather than at 3am on the one PR that hits it.
	for _, engine := range cfg.ReachableEngines() {
		if _, err := review.NewEngine(cfg.Review.WithPolicy(config.Policy{Engine: engine})); err != nil {
			return scheduler.Deps{}, err
		}
	}
	ghUser := resolveGHUser(ctx, cfg, warnf)
	disc := discover.New(cfgFn, s, logs.infof).WithWarnf(logs.warnf).WithSelfLogin(ghUser).WithStatusPath(statusPath)
	return scheduler.Deps{
		Store:   s,
		Config:  cfgFn,
		Sweeper: disc,
		GHUser:  ghUser,
		Logf:    logs.infof,
		Usage:   usageFn,
		Price:   estimator(prices),
	}, nil
}
