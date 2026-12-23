//go:build integration

package store

import (
	"context"
	"fmt"
	"math"
	"strings"
	"testing"
	"time"
)

// TestCompleteSHAGate pins the mid-review race: if the row's head advanced
// while the engine ran, Complete must record history but keep the (newer)
// row, clearing its claim so the next cycle picks it up.
func TestCompleteSHAGate(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 8, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	mustClaim(t, s, "o/r", 8, time.Now(), "/tmp/example-workdir-8")
	// Discovery updates the head mid-review.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 8, Type: TypeRefreshed, HeadSHA: "sha2"}); err != nil {
		t.Fatal(err)
	}
	// Engine finishes reviewing sha1.
	if err := s.Complete(ctx, Review{Repo: "o/r", Number: 8, HeadSHA: "sha1", WorkDir: "/tmp/example-workdir-8", Verdict: "COMMENTED", ReviewedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	c, ok := getQueued(t, s, "o/r", 8)
	if !ok {
		t.Fatal("row with newer SHA must survive Complete")
	}
	if c.HeadSHA != "sha2" || c.ClaimedAt != nil {
		t.Errorf("surviving row must carry sha2 unclaimed, got %+v", c)
	}
	if last, ok, _ := s.LastOutcome(ctx, "o/r", 8); !ok || last.HeadSHA != "sha1" {
		t.Errorf("history must still record the sha1 outcome, got ok=%v %+v", ok, last)
	}

	// NULL boundary: an empty SHA renders as NULL. history.head_sha is NOT
	// NULL, so such a row could never Complete (the transaction would abort
	// every cycle, leaving the row stuck). Enqueue must refuse it at the
	// entrance so the queue can't hold un-completable work.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 9, Type: TypeNew, HeadSHA: ""}); err == nil {
		t.Error("enqueueing an empty head SHA must be rejected: the row could never Complete")
	}
	if _, ok := getQueued(t, s, "o/r", 9); ok {
		t.Error("rejected empty-SHA candidate must not be enqueued")
	}
}

// TestListReviewsSince pins the dashboard feed's time filter: the boundary
// row (reviewed_at == since) is included, earlier rows are excluded, results
// come oldest-first, and a zero since means "no lower bound" (matching
// FreshTokens) rather than silently matching nothing via `>= NULL`.
func TestListReviewsSince(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	base := time.Date(2026, 7, 10, 12, 0, 0, 0, time.UTC)
	for i, at := range []time.Time{base.Add(-time.Hour), base, base.Add(time.Hour)} {
		rec := Review{Repo: "o/r", Number: 50 + i, HeadSHA: "sha", Verdict: "COMMENTED", ReviewedAt: at}
		if err := s.Complete(ctx, rec); err != nil {
			t.Fatal(err)
		}
	}

	got, err := s.ListReviewsSince(ctx, base)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].Number != 51 || got[1].Number != 52 {
		t.Fatalf("since filter must include the boundary row, oldest first; got %+v", got)
	}

	all, err := s.ListReviewsSince(ctx, time.Time{})
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != 3 {
		t.Fatalf("zero since must mean no lower bound, got %d rows", len(all))
	}
}

func TestLastReviewVsLastOutcome(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	base := time.Now().Add(-time.Hour)
	steps := []Review{
		{Repo: "o/r", Number: 9, HeadSHA: "sha1", Verdict: "COMMENTED", ReviewedAt: base},
		{Repo: "o/r", Number: 9, HeadSHA: "sha2", Verdict: "SKIPPED", ReviewedAt: base.Add(time.Minute)},
		{Repo: "o/r", Number: 9, HeadSHA: "sha3", Verdict: "ERROR", ReviewedAt: base.Add(2 * time.Minute)},
	}
	for _, r := range steps {
		if err := s.Enqueue(ctx, Candidate{Repo: r.Repo, Number: r.Number, Type: TypeNew, HeadSHA: r.HeadSHA}); err != nil {
			t.Fatal(err)
		}
		if err := s.Complete(ctx, r); err != nil {
			t.Fatal(err)
		}
	}

	real, ok, err := s.LastReview(ctx, "o/r", 9)
	if err != nil || !ok {
		t.Fatalf("LastReview: ok=%v err=%v", ok, err)
	}
	if real.Verdict != "COMMENTED" || real.HeadSHA != "sha1" {
		t.Errorf("LastReview must skip SKIPPED/ERROR rows, got %+v", real)
	}
	outcome, ok, err := s.LastOutcome(ctx, "o/r", 9)
	if err != nil || !ok {
		t.Fatalf("LastOutcome: ok=%v err=%v", ok, err)
	}
	if outcome.Verdict != "ERROR" || outcome.HeadSHA != "sha3" {
		t.Errorf("LastOutcome must see every verdict, got %+v", outcome)
	}
	recent, err := s.RecentOutcomes(ctx, "o/r", 9, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(recent) != 2 || recent[0].HeadSHA != "sha3" || recent[1].HeadSHA != "sha2" {
		t.Errorf("RecentOutcomes must return the newest rows of any verdict, newest first, got %+v", recent)
	}
	// Duplicates per PR are the point of history: all three rows exist.
	page, err := s.SearchReviews(ctx, ReviewQuery{Limit: 10})
	all := page.Reviews
	if err != nil || len(all) != 3 {
		t.Errorf("history must keep duplicates: %d rows err=%v", len(all), err)
	}
}

// TestCompleteSnapshotRoundTrip pins the display snapshot: Title and Author
// written by Complete must read back intact through history (guards the
// positional INSERT's column/value alignment), including hostile strings
// through the nullText() escaping on the new columns.
func TestCompleteSnapshotRoundTrip(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	title := `feat: O'Neill's "quoted" title`
	c := Candidate{Repo: "o/r", Number: 21, Type: TypeNew, Title: title, Author: "o'connor", HeadSHA: "sha1"}
	if err := s.Enqueue(ctx, c); err != nil {
		t.Fatal(err)
	}
	mustClaim(t, s, "o/r", 21, time.Now(), "/tmp/example-workdir-21")
	rec := ReviewFrom(c, "COMMENTED", "test-engine", time.Now().Add(-90*time.Second))
	rec.WorkDir = "/tmp/example-workdir-21"
	rec.TokensUsed = 192575
	rec.FreshTokens = 42575
	rec.InputTokens = 40000
	rec.OutputTokens = 2000
	rec.CacheWriteTokens = 575
	rec.CacheReadTokens = 150000
	rec.ReasoningTokens = 900
	rec.UsageRaw = `[{"input_tokens":40000,"service_tier":"standard"}]`
	rec.EstCostUSD = 0.4177
	rec.Model = "gpt-5.6-terra"
	rec.Effort = "high"
	rec.EngineVersion = "Codex CLI 0.144.0"
	rec.CostUSD = 0.6231
	if err := s.Complete(ctx, rec); err != nil {
		t.Fatal(err)
	}
	last, ok, err := s.LastOutcome(ctx, "o/r", 21)
	if err != nil || !ok {
		t.Fatalf("history row missing: ok=%v err=%v", ok, err)
	}
	// Distinct values on purpose: the INSERT is a positional %d list and these
	// three are all ints, so equal values would let a swap read back clean.
	if last.TokensUsed != 192575 || last.FreshTokens != 42575 || last.CacheReadTokens != 150000 {
		t.Errorf("token columns misaligned: total=%d fresh=%d cached=%d",
			last.TokensUsed, last.FreshTokens, last.CacheReadTokens)
	}
	if last.InputTokens != 40000 || last.OutputTokens != 2000 || last.CacheWriteTokens != 575 || last.ReasoningTokens != 900 {
		t.Errorf("per-class columns misaligned: in=%d out=%d write=%d reasoning=%d",
			last.InputTokens, last.OutputTokens, last.CacheWriteTokens, last.ReasoningTokens)
	}
	// The escape hatch is only an escape hatch if it survives the round trip.
	if !strings.Contains(last.UsageRaw, `"service_tier":"standard"`) {
		t.Errorf("verbatim usage payload lost: %q", last.UsageRaw)
	}
	if last.Title != title || last.Author != "o'connor" {
		t.Errorf("snapshot corrupted: title=%q author=%q", last.Title, last.Author)
	}
	if last.Verdict != "COMMENTED" || last.Engine != "test-engine" || last.HeadSHA != "sha1" {
		t.Errorf("columns misaligned: %+v", last)
	}
	if last.DurationSecs < 89 || last.DurationSecs > 95 {
		t.Errorf("duration_secs = %d, want ~90", last.DurationSecs)
	}
	if last.WorkDir != "/tmp/example-workdir-21" {
		t.Errorf("work_dir = %q, want the claimed workspace", last.WorkDir)
	}
	if last.TokensUsed != 192575 {
		t.Errorf("tokens_used = %d, want 192575", last.TokensUsed)
	}
	if last.Model != "gpt-5.6-terra" || last.Effort != "high" {
		t.Errorf("model/effort = %q/%q, want gpt-5.6-terra/high", last.Model, last.Effort)
	}
	if last.EngineVersion != "Codex CLI 0.144.0" {
		t.Errorf("engine_version = %q", last.EngineVersion)
	}
	// Cost is the one float column, so it round-trips through its own SQL
	// literal formatter and scan path; sub-cent precision must survive both.
	if last.CostUSD != 0.6231 {
		t.Errorf("cost_usd = %v, want 0.6231", last.CostUSD)
	}
	// Both spend figures round-trip, and the reported one wins: an estimate
	// must never displace what the engine itself said the run cost.
	if last.EstCostUSD != 0.4177 {
		t.Errorf("est_cost_usd = %v, want 0.4177", last.EstCostUSD)
	}
	if last.EffectiveCostUSD() != 0.6231 || last.CostEstimated() {
		t.Errorf("effective cost = %v estimated=%v, want the reported 0.6231",
			last.EffectiveCostUSD(), last.CostEstimated())
	}
	page, err := s.SearchReviews(ctx, ReviewQuery{Limit: 5})
	all := page.Reviews
	if err != nil || len(all) != 1 || all[0].Title != title {
		t.Errorf("SearchReviews must carry the snapshot too: %+v err=%v", all, err)
	}
	// The SQL aggregate must sum the comparable figure, not the cache-inflated
	// total: Overview and the Metrics page read the same history and used to
	// disagree by everything cached.
	if total, err := s.FreshTokens(ctx, time.Time{}); err != nil || total != 42575 {
		t.Errorf("FreshTokens(all time) = %d err=%v, want 42575 (not the 192575 total)", total, err)
	}
	if recent, err := s.FreshTokens(ctx, time.Now().Add(-time.Hour)); err != nil || recent != 42575 {
		t.Errorf("FreshTokens(last hour) = %d err=%v, want 42575", recent, err)
	}
	if none, err := s.FreshTokens(ctx, time.Now().Add(time.Hour)); err != nil || none != 0 {
		t.Errorf("FreshTokens(future window) = %d err=%v, want 0", none, err)
	}
}

// EstimateCosts fills gaps and only gaps: a row already valued keeps its
// figure, so a later run at newer rates cannot rewrite what a past review
// cost. A model the table does not list stays unpriced rather than free.
func TestEstimateCostsFillsOnlyTheGaps(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	add := func(number int, model string, est float64, in, out, cw, cr int) {
		c := Candidate{Repo: "o/r", Number: number, Type: TypeNew, HeadSHA: fmt.Sprintf("sha%d", number)}
		if err := s.Enqueue(ctx, c); err != nil {
			t.Fatal(err)
		}
		rec := ReviewFrom(c, VerdictApproved, "codex", time.Time{})
		rec.Model, rec.EstCostUSD = model, est
		rec.InputTokens, rec.OutputTokens, rec.CacheWriteTokens, rec.CacheReadTokens = in, out, cw, cr
		if err := s.Complete(ctx, rec); err != nil {
			t.Fatal(err)
		}
	}
	// Nonzero cache WRITES on purpose. Every row here used to have cw=0 and
	// every rates map omitted CacheWrite, so the cache_write_tokens term of the
	// SQL was multiplied by zero on both sides and deleting it left this test
	// green — on the class the EffectiveCacheWrite comment says was already
	// silently under-valued once, and the class that dominates token volume.
	add(1, "priced-model", 0, 100_000, 10_000, 50_000, 200_000) // needs a valuation
	add(2, "priced-model", 9.99, 100_000, 10_000, 0, 0)         // already valued
	add(3, "unlisted-model", 0, 50_000, 5_000, 0, 0)            // no rates for it
	add(4, "priced-model", 0, 0, 0, 0, 0)                       // no split to price

	models, err := s.UnpricedModels(ctx)
	if err != nil {
		t.Fatal(err)
	}
	// Only rows that could be valued and have not been: not the valued one,
	// not the one with no split.
	if got := len(models); got != 2 {
		t.Errorf("unpriced models = %v, want the two with a split and no estimate", models)
	}

	n, err := s.EstimateCosts(ctx, map[string]CostRates{
		"priced-model": {Input: 2e-06, Output: 1e-05, CacheWrite: 4e-06, CacheRead: 2e-07},
	})
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Errorf("valued %d rows, want just the one gap", n)
	}

	byNumber := map[int]Review{}
	page, err := s.SearchReviews(ctx, ReviewQuery{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	all := page.Reviews
	for _, r := range all {
		byNumber[r.Number] = r
	}
	// 100k*2e-6 + 10k*1e-5 + 50k*4e-6 + 200k*2e-7 = 0.2 + 0.1 + 0.2 + 0.04
	if got := byNumber[1].EstCostUSD; math.Abs(got-0.54) > 1e-9 {
		t.Errorf("gap row valued %v, want 0.54", got)
	}
	// The same figure the Go pricing path would produce, compared through the
	// real SQL rather than against a Go transcription of the same arithmetic:
	// a test that re-implements the multiplication cannot notice the statement
	// losing a term.
	want := CostRates{Input: 2e-06, Output: 1e-05, CacheWrite: 4e-06, CacheRead: 2e-07}
	expected := 100_000*want.Input + 10_000*want.Output + 50_000*want.CacheWrite + 200_000*want.CacheRead
	if got := byNumber[1].EstCostUSD; math.Abs(got-expected) > 1e-9 {
		t.Errorf("SQL valued %v, Go arithmetic says %v", got, expected)
	}
	if got := byNumber[2].EstCostUSD; got != 9.99 {
		t.Errorf("already-valued row = %v, want its 9.99 kept", got)
	}
	if got := byNumber[3].EstCostUSD; got != 0 {
		t.Errorf("unlisted model = %v, want no estimate rather than a zero-priced one", got)
	}
}

// AppendHistory differs from Complete in exactly one way that matters: the
// queue row survives. An abandoned review still has work pending, so retiring
// its row would be the black hole the record exists to prevent.
func TestAppendHistoryLeavesTheQueueRowPending(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	c := Candidate{Repo: "o/r", Number: 42, Type: TypeNew, HeadSHA: "sha42"}
	if err := s.Enqueue(ctx, c); err != nil {
		t.Fatal(err)
	}
	rec := ReviewFrom(c, VerdictError, EngineAbandoned, time.Now().Add(-3*time.Minute))
	rec.WorkDir = "/tmp/interrupted-workdir"
	if err := s.AppendHistory(ctx, rec); err != nil {
		t.Fatal(err)
	}

	queued, err := s.ListQueue(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(queued) != 1 {
		t.Fatalf("queue rows = %d, want the pending work to survive the record", len(queued))
	}

	last, ok, err := s.LastOutcome(ctx, "o/r", 42)
	if err != nil || !ok {
		t.Fatalf("history row missing: ok=%v err=%v", ok, err)
	}
	// The work dir is the point: it is what keeps the interrupted run's
	// transcript reachable once the next claim allocates a fresh one.
	if last.WorkDir != "/tmp/interrupted-workdir" {
		t.Errorf("work_dir = %q, want the interrupted run's kept", last.WorkDir)
	}
	if last.DurationSecs <= 0 {
		t.Errorf("duration = %d, want the time spent before the interruption", last.DurationSecs)
	}
}

// TestCompleteRecordsSteering pins the one moment an instruction can be kept.
// Steering lives on the queue row, Complete retires that row, so if the
// outcome does not carry a copy the answer to "why did it say that" is gone
// the instant a review finishes.
func TestCompleteRecordsSteering(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	steered := Candidate{Repo: "o/r", Number: 71, Type: TypeNew, HeadSHA: "sha71", Title: "T", Author: "octocat",
		Steering: &Steering{Message: "focus on the rollback path", SetBy: "octocat", SetAt: time.Now().UTC().Truncate(time.Second)}}
	plain := Candidate{Repo: "o/r", Number: 72, Type: TypeNew, HeadSHA: "sha72", Title: "T", Author: "octocat"}
	for _, c := range []Candidate{steered, plain} {
		if err := s.Enqueue(ctx, c); err != nil {
			t.Fatal(err)
		}
		if err := s.Complete(ctx, ReviewFrom(c, VerdictCommented, "codex", time.Now().Add(-time.Minute))); err != nil {
			t.Fatal(err)
		}
	}

	page, err := s.SearchReviews(ctx, ReviewQuery{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	byNumber := map[int]Review{}
	for _, r := range page.Reviews {
		byNumber[r.Number] = r
	}

	got := byNumber[71].Steering
	if got == nil {
		t.Fatalf("the instruction must outlive the queue row it was written on, got %+v", byNumber[71])
	}
	if got.Message != steered.Steering.Message || got.SetBy != "octocat" {
		t.Errorf("steering = %+v, want the message and its author", got)
	}
	if !got.SetAt.Equal(steered.Steering.SetAt) {
		t.Errorf("set_at = %v, want %v", got.SetAt, steered.Steering.SetAt)
	}

	// An unsteered review records no steering, so the two cases are
	// distinguishable — for rows written from here on. A row predating the
	// columns reads nil too, which is why nothing may render nil as proof that
	// no instruction was given.
	if byNumber[72].Steering != nil {
		t.Errorf("an unsteered review must carry none, got %+v", byNumber[72].Steering)
	}

	// The queue is empty again: recording a copy must not keep the row alive.
	if _, ok := getQueued(t, s, "o/r", 71); ok {
		t.Error("Complete must still retire the row it copied from")
	}
}
