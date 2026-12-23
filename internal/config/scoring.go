package config

// Author scoring: the on-disk shape, and how it resolves into the flat
// ruleset internal/score actually computes with.
//
// The split is deliberate. This document is OPTIONAL everywhere: every
// multiplier is a *float64 so that an explicit 0 ("approving is worth
// nothing") is distinguishable from unset ("use the default"), and every
// field may be narrowed per repo. score.Rules is the resolved form, with no
// optionality left to reason about and, importantly, no maps: that is what
// lets score.Rules.Hash be stable without a canonicalisation step.

import (
	"cmp"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/shhac/crew-code-review/internal/score"
)

// VerdictMultipliers scales a score by what the review concluded.
type VerdictMultipliers struct {
	Approved         *float64 `json:"approved,omitempty"`
	Commented        *float64 `json:"commented,omitempty"`
	RequestedChanges *float64 `json:"requested_changes,omitempty"`
}

// ScoringSettings is the scoring policy, globally and per repo.
//
// Repos holds partial overrides keyed by "owner/name". A repo entry patches
// the base field by field; its slice fields REPLACE rather than append, and a
// nested repos inside one is a configuration error rather than a silent
// no-op.
type ScoringSettings struct {
	// Mode is the global switch: ScoringEnabled, ScoringLeaderboardOnly, or
	// ScoringDisabled. Empty means enabled.
	Mode string `json:"mode,omitempty"`
	// Enabled is the pre-Mode switch, still honoured so a config written
	// against it keeps its meaning: false reads as ScoringDisabled. Mode wins
	// when both are set. New configs should use mode.
	Enabled *bool `json:"enabled,omitempty"`
	// PieceLines is the changed-line count that earns the most points per
	// line: the size to aim for when splitting a large change up.
	PieceLines *float64 `json:"piece_lines,omitempty"`
	// SizePoints is the most a single PR can earn for its size alone.
	SizePoints *float64 `json:"size_points,omitempty"`
	// SizeFalloff is how sharply a PR stops being worth more as it grows.
	SizeFalloff *float64 `json:"size_falloff,omitempty"`
	// RemovalPointsPer100 is what a hundred net removed lines earn on top.
	RemovalPointsPer100 *float64 `json:"removal_points_per_100,omitempty"`

	Verdicts         VerdictMultipliers `json:"verdicts,omitempty"`
	AttemptDecay     *float64           `json:"attempt_decay,omitempty"`
	ExcludePaths     []string           `json:"exclude_paths,omitempty"`
	UseGitattributes *bool              `json:"use_gitattributes,omitempty"`

	// The dials of the ladder-and-exponent ruleset, kept ONLY so a config
	// written against it is told rather than silently scored under the new
	// defaults. Nothing reads them; ValidateScoring names any that are set.
	//
	// That model was base x (churn/churn_unit)^churn_exponent x a tier
	// multiplier, where churn weighted deletions and a separate bonus paid for
	// shrinking. None of those terms survive and there is no honest automatic
	// translation, because the shapes they describe are not expressible here:
	// the tier ladder could put arbitrary peaks and cliffs anywhere.
	Base           *float64          `json:"base,omitempty"`
	ChurnUnit      *float64          `json:"churn_unit,omitempty"`
	ChurnExponent  *float64          `json:"churn_exponent,omitempty"`
	DeletionWeight *float64          `json:"deletion_weight,omitempty"`
	ShrinkBonus    *float64          `json:"shrink_bonus,omitempty"`
	Curve          string            `json:"curve,omitempty"`
	Buckets        []json.RawMessage `json:"buckets,omitempty"`

	Repos map[string]ScoringSettings `json:"repos,omitempty"`
}

// Scoring modes.
//
// The middle one exists because scoring's only ongoing cost is a per-review
// GitHub call to measure the diff. Turning that off should not also hide the
// points people have already earned, so stopping the work and hiding the
// results are deliberately separate switches.
const (
	ScoringEnabled         = "enabled"          // measure and score new reviews, show the leaderboard
	ScoringLeaderboardOnly = "leaderboard-only" // stop measuring; keep showing what is already scored
	ScoringDisabled        = "disabled"         // no scoring, and the leaderboard is hidden
)

// ScoringModes are the valid values of scoring.mode.
var ScoringModes = []string{ScoringEnabled, ScoringLeaderboardOnly, ScoringDisabled}

// ValidScoringMode reports whether s names a scoring mode.
func ValidScoringMode(s string) bool { return slices.Contains(ScoringModes, s) }

// ScoringMode is the effective mode for one repo.
//
// An unrecognised value reads as enabled rather than silently switching
// scoring off: a typo in a mode name must not quietly stop recording points,
// which is the failure nobody would notice. ValidateScoring reports it through
// doctor instead.
func (c Config) ScoringMode(repo string) string {
	mode, enabled := effectiveMode(c.scoringLayers(repo))
	if mode != "" {
		if ValidScoringMode(mode) {
			return mode
		}
		return ScoringEnabled
	}
	// The pre-Mode switch. Only false is meaningful: it meant "do not score",
	// which is exactly ScoringDisabled.
	if !enabled {
		return ScoringDisabled
	}
	return ScoringEnabled
}

// effectiveMode reads the two switches down the layers, each the last one set.
// They are kept apart because Mode wins from any layer: a repo's enabled does
// not outrank a global mode.
func effectiveMode(layers []ScoringSettings) (mode string, enabled bool) {
	enabled = true
	for _, s := range layers {
		mode = cmp.Or(s.Mode, mode)
		if s.Enabled != nil {
			enabled = *s.Enabled
		}
	}
	return mode, enabled
}

// ScoringEnabled reports whether completed reviews are measured and scored.
// False in both leaderboard-only and disabled, which is what removes the
// per-review GitHub call that scoring otherwise adds.
func (c Config) ScoringEnabled(repo string) bool {
	return c.ScoringMode(repo) == ScoringEnabled
}

// LeaderboardVisible reports whether the standings should be shown at all.
// Only a fully disabled mode hides them: turning off the measuring is not a
// reason to hide the points already earned.
func (c Config) LeaderboardVisible(repo string) bool {
	return c.ScoringMode(repo) != ScoringDisabled
}

// ResolveScoring returns the effective ruleset for one repo: defaults, with
// the global block patched over them, with the repo's own entry patched over
// that.
//
// An invalid result falls back to the shipped defaults rather than refusing to
// score, matching Read's treatment of a corrupt file: a bad multiplier must
// not wedge the reviewer. Silence would be the wrong half of that bargain
// though, so ValidateScoring reports the same problem through doctor, where
// somebody will actually see it.
func (c Config) ResolveScoring(repo string) score.Rules {
	r := layeredRules(c.scoringLayers(repo))
	if err := r.Validate(); err != nil {
		return score.DefaultRules()
	}
	return r
}

// scoringLayers are the settings in force for one repo, each laid over the
// ones before it: the global block, then the repo's own entry if it has one.
//
// The entry is found through the package's own repo-keyed lookup, so repo
// identity is case-insensitive here as everywhere else in this config
// (RepoMatches), and a config carrying both "Owner/Name" and "owner/name"
// resolves the same way on every call instead of however the map happened to
// iterate.
func (c Config) scoringLayers(repo string) []ScoringSettings {
	layers := []ScoringSettings{c.Scoring}
	if override, _, ok := lookupRepo(c.Scoring.Repos, repo); ok {
		layers = append(layers, override)
	}
	return layers
}

// layeredRules lays settings over the shipped defaults, in order.
func layeredRules(layers []ScoringSettings) score.Rules {
	r := score.DefaultRules()
	for _, s := range layers {
		r = applyScoring(r, s)
	}
	return r
}

// applyScoring lays one settings document over a ruleset. This is the only
// place a dial is patched, so one added here is honoured at every level.
func applyScoring(r score.Rules, s ScoringSettings) score.Rules {
	r.PieceLines = floatOr(s.PieceLines, r.PieceLines)
	r.SizePoints = floatOr(s.SizePoints, r.SizePoints)
	r.SizeFalloff = floatOr(s.SizeFalloff, r.SizeFalloff)
	r.RemovalPointsPer100 = floatOr(s.RemovalPointsPer100, r.RemovalPointsPer100)
	r.AttemptDecay = floatOr(s.AttemptDecay, r.AttemptDecay)
	r.Approved = floatOr(s.Verdicts.Approved, r.Approved)
	r.Commented = floatOr(s.Verdicts.Commented, r.Commented)
	r.RequestedChanges = floatOr(s.Verdicts.RequestedChanges, r.RequestedChanges)
	if s.UseGitattributes != nil {
		r.UseGitattributes = *s.UseGitattributes
	}
	// A list replaces the one below it rather than adding to it, so a repo can
	// exclude less than the global policy does, down to nothing. Sorted, so
	// reordering the list in config.json does not change the hash and fake a
	// policy change nobody made. Copied because Rules is treated as immutable,
	// and to nil when empty, which hashes as no list at all.
	if s.ExcludePaths != nil {
		r.ExcludePaths = append([]string(nil), s.ExcludePaths...)
		slices.Sort(r.ExcludePaths)
	}
	return r
}

func floatOr(p *float64, fallback float64) float64 {
	if p == nil {
		return fallback
	}
	return *p
}

// ScoringScopedRepos are the repos that narrow the global scoring policy with
// one of their own, sorted.
//
// Surfaced so that anything showing "the" scoring rules can say whose they
// are. The dashboard resolves the global policy for its ladder and its
// calculator, which is the right default and a quiet lie for a repo scored
// under different numbers. Never nil: the page reads the length of what this
// becomes in JSON, and a nil slice becomes null.
func (c Config) ScoringScopedRepos() []string {
	repos := slices.AppendSeq([]string{}, maps.Keys(c.Scoring.Repos))
	slices.Sort(repos)
	return repos
}

// CurrentRuleHashes is the ruleset hash each repo is scored under right now,
// keyed by repo, with "" holding the hash for any repo that has no override.
//
// This is what makes "which rows predate the current policy" answerable across
// repos that are deliberately scored under different rules: a sweep compares
// each row against its OWN repo's hash rather than against one global figure
// that its repo never used.
func (c Config) CurrentRuleHashes() map[string]string {
	out := map[string]string{"": c.ResolveScoring("").Hash()}
	for repo := range c.Scoring.Repos {
		out[repo] = c.ResolveScoring(repo).Hash()
	}
	return out
}

// ValidateScoring reports scoring misconfigurations, globally and per repo.
//
// It exists because ResolveScoring deliberately swallows a bad ruleset and
// scores at defaults instead of failing a review. That is the right call at
// review time and the wrong one as the only signal, so the same problem is
// surfaced here, through the seam doctor and boot validation share. Without
// it an inverted bucket ladder scores every PR at defaults forever and says
// nothing.
func (c Config) ValidateScoring() []string {
	var problems []string
	problems = append(problems, scoringProblems("scoring", c.Scoring)...)
	for _, repo := range slices.Sorted(maps.Keys(c.Scoring.Repos)) {
		over := c.Scoring.Repos[repo]
		prefix := fmt.Sprintf("scoring.repos.%s", repo)
		if len(over.Repos) > 0 {
			problems = append(problems, prefix+".repos is nested inside a repo override and would never be read; move it to scoring.repos")
		}
		problems = append(problems, scoringProblems(prefix, c.Scoring, over)...)
	}
	return problems
}

// retiredKeys are the dials of the previous ruleset and what to reach for
// instead. Named rather than translated: the old shape could express policies
// this one deliberately cannot, so a silent mapping would be a guess about
// what somebody meant.
func retiredKeys(s ScoringSettings) []string {
	var found []string
	for _, k := range []struct {
		name string
		set  bool
		use  string
	}{
		{"base", s.Base != nil, "size_points"},
		{"churn_unit", s.ChurnUnit != nil, "piece_lines"},
		{"churn_exponent", s.ChurnExponent != nil, "size_falloff"},
		{"deletion_weight", s.DeletionWeight != nil, "removal_points_per_100"},
		{"shrink_bonus", s.ShrinkBonus != nil, "removal_points_per_100"},
		{"curve", s.Curve != "", "size_falloff"},
		{"buckets", len(s.Buckets) > 0, "piece_lines and size_falloff, which place the tiers"},
	} {
		if k.set {
			found = append(found, fmt.Sprintf("%s is no longer read; use %s", k.name, k.use))
		}
	}
	return found
}

// scoringProblems judges the ruleset that layers add up to, the last of them
// being the block written at prefix.
func scoringProblems(prefix string, layers ...ScoringSettings) []string {
	var problems []string
	// Retired fields are diagnosed where written: an inherited one is the
	// global block's problem, not the repo's.
	for _, retired := range retiredKeys(layers[len(layers)-1]) {
		problems = append(problems, prefix+"."+retired)
	}
	if mode, _ := effectiveMode(layers); mode != "" && !ValidScoringMode(mode) {
		problems = append(problems, fmt.Sprintf("%s.mode is %q; valid: %s (reading it as %q meanwhile)",
			prefix, mode, strings.Join(ScoringModes, ", "), ScoringEnabled))
	}
	if err := layeredRules(layers).Validate(); err != nil {
		problems = append(problems, fmt.Sprintf("%s: %v", prefix, err))
	}
	return problems
}
