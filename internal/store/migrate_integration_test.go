//go:build integration

package store

import (
	"context"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/shhac/crew-code-review/internal/config"
)

// TestReadOnlyStoreReadsButRefusesWrites covers the inspect-only store used by
// `serve --read-only`: it attaches to an existing DB without applying the schema,
// can read, and lets DuckDB refuse any write.
func TestReadOnlyStoreReadsButRefusesWrites(t *testing.T) {
	if _, err := exec.LookPath("duckdb"); err != nil {
		t.Skip("duckdb CLI not on PATH")
	}
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "ro.duckdb")

	// Seed one queue row through a normal read-write store.
	rw, err := Open("duckdb", path)
	if err != nil {
		t.Fatal(err)
	}
	if err := rw.Init(ctx); err != nil {
		t.Fatal(err)
	}
	if err := rw.Enqueue(ctx, Candidate{Repo: "o/r", Number: 7, Type: TypeNew, URL: "u", HeadSHA: "sha1", DiscoveredAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	_ = rw.Close()

	// A read-only store attaches (no schema write) and can read the seeded row.
	ro, err := OpenReadOnly("duckdb", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ro.Close() })
	if err := ro.Init(ctx); err != nil {
		t.Fatalf("read-only Init should validate reachability, got %v", err)
	}
	if _, ok := getQueued(t, ro, "o/r", 7); !ok {
		t.Fatal("read-only store did not see the seeded row")
	}

	// Writes are refused by DuckDB itself; no per-method guard needed.
	if err := ro.Enqueue(ctx, Candidate{Repo: "o/r", Number: 8, Type: TypeNew, HeadSHA: "sha"}); err == nil {
		t.Fatal("read-only store accepted a write")
	}
}

// TestAuthorGroupBackfillsLegacyRows: rows written before group_name existed
// WERE the allow list, which meant exactly "this author may be approved". They
// must keep meaning that, so an upgraded store behaves identically.
func TestAuthorGroupBackfillsLegacyRows(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	d, ok := s.(*duckDB)
	if !ok {
		t.Skip("legacy backfill is a duckdb concern")
	}
	// A pre-groups row: every column except group_name.
	if err := d.exec(ctx, `INSERT INTO allowed_authors (repo, github_handle, name) VALUES ('org/repo-a', 'legacy', 'Legacy L')`); err != nil {
		t.Fatal(err)
	}
	if err := d.exec(ctx, `UPDATE allowed_authors SET group_name = NULL WHERE github_handle = 'legacy'`); err != nil {
		t.Fatal(err)
	}

	got, err := s.AuthorGroup(ctx, "org/repo-a", "legacy")
	if err != nil {
		t.Fatal(err)
	}
	if got.Group != config.GroupApprover {
		t.Errorf("a null group_name must read as %q, got %q", config.GroupApprover, got.Group)
	}
	authors, err := s.ListAuthors(ctx, "org/repo-a", "")
	if err != nil {
		t.Fatal(err)
	}
	if len(authors) != 1 || authors[0].Group != config.GroupApprover {
		t.Errorf("listing must show the same backfilled group, got %+v", authors)
	}
}

// TestInitMigratesPreExistingHistory runs Init against a store shaped the way
// v0.21.1 left it: a populated codex_version column and no engine_version.
//
// Every other test here starts from an empty temp store, where CREATE TABLE
// already has the current columns and the migration block is a no-op — so the
// path that actually matters (real history, a backfill, and a column DROP)
// was never exercised. The schema comment notes this add/backfill/drop shape
// is likely to recur for future renames, which is exactly why it needs a
// regression test rather than a one-off manual check.
func TestInitMigratesPreExistingHistory(t *testing.T) {
	if _, err := exec.LookPath("duckdb"); err != nil {
		t.Skip("duckdb CLI not on PATH")
	}
	path := filepath.Join(t.TempDir(), "legacy.duckdb")

	// Seed the old shape directly, bypassing Store so no current-schema DDL runs.
	seed := `CREATE TABLE history (
	  repo TEXT NOT NULL, number INTEGER NOT NULL, title TEXT, author TEXT,
	  head_sha TEXT NOT NULL, verdict TEXT NOT NULL, engine TEXT, model TEXT,
	  effort TEXT, codex_version TEXT, reviewed_at TIMESTAMP NOT NULL,
	  duration_secs INTEGER NOT NULL DEFAULT 0, work_dir TEXT,
	  tokens_used INTEGER NOT NULL DEFAULT 0);
	INSERT INTO history VALUES ('o/r', 7, 'legacy row', 'someone', 'sha7',
	  'APPROVED', 'codex', 'gpt-5.6', 'high', 'codex-cli 0.144.5', now(), 42,
	  '/tmp/wd', 1000);
	INSERT INTO history VALUES ('o/r', 8, 'legacy claude row', 'someone', 'sha8',
	  'APPROVED', 'claude', 'claude-opus-5', 'medium', 'claude 2.1.0', now(), 500,
	  '/tmp/wd8', 3700000);
	CREATE TABLE queue (repo TEXT NOT NULL, number INTEGER NOT NULL,
	  type TEXT NOT NULL, PRIMARY KEY (repo, number));`
	if out, err := exec.Command("duckdb", path, "-c", seed).CombinedOutput(); err != nil {
		t.Fatalf("seed legacy store: %v\n%s", err, out)
	}

	s, err := Open("duckdb", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })

	ctx := context.Background()
	// Init twice: the migration must be idempotent, since it runs every boot.
	for i := range 2 {
		if err := s.Init(ctx); err != nil {
			t.Fatalf("Init #%d: %v", i+1, err)
		}
	}

	found, err := s.SearchReviews(ctx, ReviewQuery{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	reviews := found.Reviews
	if len(reviews) != 2 {
		t.Fatalf("history rows = %d, want the seeded rows to survive", len(reviews))
	}
	byEngine := map[string]Review{}
	for _, r := range reviews {
		byEngine[r.Engine] = r
	}
	// The value must have been carried across, not dropped with the column.
	if got := byEngine["codex"].EngineVersion; got != "codex-cli 0.144.5" {
		t.Errorf("engine_version = %q, want the backfilled codex_version", got)
	}
	if byEngine["codex"].TokensUsed != 1000 || byEngine["codex"].Title != "legacy row" {
		t.Errorf("unrelated columns disturbed: %+v", byEngine["codex"])
	}
	// The fresh_tokens backfill turns on what an engine's total meant before
	// the column existed. codex never counted cached re-reads, so its total IS
	// the fresh count; claude's was cache-inflated and its split is gone, so
	// the row must read as unknown rather than charting at its inflated total.
	if got := byEngine["codex"].FreshTokens; got != 1000 {
		t.Errorf("codex fresh_tokens = %d, want its total 1000 backfilled", got)
	}
	if got := byEngine["claude"].FreshTokens; got != 0 {
		t.Errorf("claude fresh_tokens = %d, want 0 (unknown): its 3.7M total is cache-inflated", got)
	}
	if got := byEngine["claude"].TokensUsed; got != 3_700_000 {
		t.Errorf("claude tokens_used = %d, want the recorded total kept", got)
	}

	// And the retired column is gone rather than lingering.
	out, err := exec.Command("duckdb", path, "-c",
		"SELECT count(*) FROM information_schema.columns WHERE table_name='history' AND column_name='codex_version';").CombinedOutput()
	if err != nil {
		t.Fatalf("column check: %v\n%s", err, out)
	}
	if !strings.Contains(string(out), "0") {
		t.Errorf("codex_version still present after migration:\n%s", out)
	}
}

// TestInitMigratesAnOldQueue covers the three copies that carry a queue row's
// state out of a shape it no longer has: one hold per row, steering in a table
// of its own, and workspaces under the tool's former name. Losing any of them
// is silent: a PR reviewed early, without its author's instruction, or with
// its transcript out of reach.
func TestInitMigratesAnOldQueue(t *testing.T) {
	if _, err := exec.LookPath("duckdb"); err != nil {
		t.Skip("duckdb CLI not on PATH")
	}
	path := filepath.Join(t.TempDir(), "legacy.duckdb")
	seed := `CREATE TABLE queue (repo TEXT NOT NULL, number INTEGER NOT NULL, type TEXT NOT NULL,
	  work_dir TEXT, eligible_at TIMESTAMP, hold_reason TEXT, PRIMARY KEY (repo, number));
	INSERT INTO queue VALUES
	  ('o/r', 1, 'new', '/state/agent-code-review/reviews/1-abc', '2026-07-01 12:30:00', 'cooldown'),
	  ('o/r', 2, 'new', '/elsewhere/2-def', NULL, NULL);
	CREATE TABLE steering (repo TEXT NOT NULL, number INTEGER NOT NULL, message TEXT NOT NULL,
	  set_by TEXT NOT NULL, set_at TIMESTAMP NOT NULL, PRIMARY KEY (repo, number));
	INSERT INTO steering VALUES
	  ('o/r', 1, 'focus on the rollback path', 'octocat', '2026-07-01 12:00:00'),
	  ('o/r', 9, 'for a PR no longer queued', 'octocat', '2026-07-01 12:00:00');`
	if out, err := exec.Command("duckdb", path, "-c", seed).CombinedOutput(); err != nil {
		t.Fatalf("seed legacy store: %v\n%s", err, out)
	}
	s, err := Open("duckdb", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	// Init twice: every one of these runs on every boot.
	for i := range 2 {
		if err := s.Init(context.Background()); err != nil {
			t.Fatalf("Init #%d: %v", i+1, err)
		}
	}

	c, ok := getQueued(t, s, "o/r", 1)
	if !ok {
		t.Fatal("the queued row did not survive")
	}
	if want := time.Date(2026, 7, 1, 12, 30, 0, 0, time.UTC); len(c.Holds) != 1 || !c.Holds[HoldCooldown].Equal(want) {
		t.Errorf("holds = %v, want the old one under its reason, until %v", c.Holds, want)
	}
	if want := "/state/app.paulie.crew-code-review/reviews/1-abc"; c.WorkDir != want {
		t.Errorf("work_dir = %q, want %q", c.WorkDir, want)
	}
	if c.Steering == nil || c.Steering.Message != "focus on the rollback path" || c.Steering.SetBy != "octocat" {
		t.Errorf("steering = %+v, want the old table's", c.Steering)
	}

	plain, ok := getQueued(t, s, "o/r", 2)
	if !ok || len(plain.Holds) != 0 || plain.Steering != nil || plain.WorkDir != "/elsewhere/2-def" {
		t.Errorf("a row with nothing to carry over = %+v (found %v), want it unchanged", plain, ok)
	}

	// The copy only fills gaps: steering edited since is not put back to what
	// the old table says on the next boot.
	if err := s.SetSteering(context.Background(), "o/r", 1, Steering{Message: "never mind", SetBy: "octocat"}); err != nil {
		t.Fatal(err)
	}
	if err := s.Init(context.Background()); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 1); c.Steering == nil || c.Steering.Message != "never mind" {
		t.Errorf("steering after an edit and a reboot = %+v, want the edit", c.Steering)
	}
}

// The legacy recovery UPDATE folds input+output+cache_creation into
// fresh_tokens, but a row the current drivers wrote also carries
// cache_write_tokens, which that sum does not know about. Re-deriving such a
// row would silently drop its cache writes, so the guard restricting the
// UPDATE to fresh_tokens = 0 rows is load-bearing and runs on every boot.
func TestInitLeavesModernTokenRowsAlone(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	c := Candidate{Repo: "o/r", Number: 9, Type: TypeNew, HeadSHA: "sha9"}
	if err := s.Enqueue(ctx, c); err != nil {
		t.Fatal(err)
	}
	rec := ReviewFrom(c, VerdictApproved, "claude", time.Time{})
	rec.TokensUsed, rec.FreshTokens = 1000, 900
	rec.InputTokens, rec.OutputTokens, rec.CacheWriteTokens, rec.CacheReadTokens = 400, 100, 400, 100
	if err := s.Complete(ctx, rec); err != nil {
		t.Fatal(err)
	}

	// Init runs the whole migration block again, as every boot does.
	if err := s.Init(ctx); err != nil {
		t.Fatal(err)
	}

	after, ok, err := s.LastOutcome(ctx, "o/r", 9)
	if err != nil || !ok {
		t.Fatalf("row missing: ok=%v err=%v", ok, err)
	}
	if after.FreshTokens != 900 {
		t.Errorf("fresh_tokens = %d, want 900 untouched: the legacy recovery re-derived it and lost the 400 cache writes", after.FreshTokens)
	}
	if after.CacheWriteTokens != 400 {
		t.Errorf("cache_write_tokens = %d, want 400", after.CacheWriteTokens)
	}
}

// TestInitMigratesPreGroupsRoster runs Init against an allowed_authors table
// shaped the way it was before groups existed: no group_name column at all.
//
// Every other roster test starts from a temp store whose CREATE TABLE already
// has the column, so the migration block is a no-op there and the path that
// actually matters was never exercised. This is the one that runs against a
// live database on upgrade, so the guarantee it carries (existing rows keep
// meaning exactly what they meant, with no user action) needs a regression
// test rather than a manual check.
func TestInitMigratesPreGroupsRoster(t *testing.T) {
	if _, err := exec.LookPath("duckdb"); err != nil {
		t.Skip("duckdb CLI not on PATH")
	}
	path := filepath.Join(t.TempDir(), "pre-groups.duckdb")

	// Seed the old shape directly, bypassing Store so no current-schema DDL runs.
	seed := `CREATE TABLE allowed_authors (
	  repo TEXT NOT NULL, github_handle TEXT NOT NULL, name TEXT, email TEXT,
	  slack_id TEXT, PRIMARY KEY (repo, github_handle));
	INSERT INTO allowed_authors VALUES ('org/repo-a', 'alice', 'Alice A', 'a@example.com', 'U1');
	INSERT INTO allowed_authors VALUES ('*', 'bob', NULL, NULL, NULL);`
	if out, err := exec.Command("duckdb", path, "-c", seed).CombinedOutput(); err != nil {
		t.Fatalf("seed pre-groups store: %v\n%s", err, out)
	}

	s, err := Open("duckdb", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })

	ctx := context.Background()
	// Init twice: the migration must be idempotent, since it runs every boot.
	for i := range 2 {
		if err := s.Init(ctx); err != nil {
			t.Fatalf("Init #%d: %v", i+1, err)
		}
	}

	authors, err := s.ListAuthors(ctx, "", "")
	if err != nil {
		t.Fatal(err)
	}
	if len(authors) != 2 {
		t.Fatalf("roster rows = %d, want both seeded rows to survive", len(authors))
	}
	for _, a := range authors {
		// The allow list meant exactly one thing, so the backfill renames an
		// implicit policy rather than making a new decision.
		if a.Group != config.GroupApprover {
			t.Errorf("%s@%s backfilled to %q, want %q", a.GitHubHandle, a.Repo, a.Group, config.GroupApprover)
		}
	}
	if authors[0].GitHubHandle != "alice" || authors[0].Name != "Alice A" ||
		authors[0].Email != "a@example.com" || authors[0].SlackID != "U1" {
		t.Errorf("unrelated columns disturbed: %+v", authors[0])
	}

	// And the lookup that gates approval agrees, on both the repo-keyed row
	// and the wildcard one.
	for _, tc := range []struct{ repo, handle string }{{"org/repo-a", "alice"}, {"org/other", "bob"}} {
		m, err := s.AuthorGroup(ctx, tc.repo, tc.handle)
		if err != nil {
			t.Fatal(err)
		}
		if m.Group != config.GroupApprover {
			t.Errorf("AuthorGroup(%q, %q) = %+v, want the approver group", tc.repo, tc.handle, m)
		}
		// An upgraded store must still approve exactly who it approved before.
		if !(config.Config{}).ResolvePolicy(tc.repo, tc.handle, m).MayApprove() {
			t.Errorf("%s@%s lost approvability across the upgrade", tc.handle, tc.repo)
		}
	}
}
