//go:build integration

package store

import (
	"context"
	"testing"
	"time"
)

// TestQueueLifecycle drives one candidate through the whole flow: enqueue,
// metadata refresh, claim, complete, asserting the queue/history invariants
// at each step.
func TestQueueLifecycle(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 7, Type: TypeNew, URL: "u", HeadSHA: "sha1", DiscoveredAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	// Re-enqueue refreshes metadata but must not duplicate (PK) nor touch
	// claim/queue_pos.
	if err := s.Reorder(ctx, []QueuePosition{{Repo: "o/r", Number: 7, Position: -1}}); err != nil {
		t.Fatal(err)
	}
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 7, Type: TypeNew, Title: "Real Title", Author: "alice", URL: "u", HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	queue, err := s.ListQueue(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(queue) != 1 {
		t.Fatalf("re-enqueue duplicated the row: %d rows", len(queue))
	}
	c := queue[0]
	if c.Title != "Real Title" || c.QueuePos != -1 || c.ClaimedAt != nil {
		t.Errorf("enqueue upsert wrong: %+v", c)
	}

	// Claim marks it in-flight.
	claimAt := time.Now().UTC().Truncate(time.Second)
	mustClaim(t, s, "o/r", 7, claimAt, "/tmp/example-workdir-7")
	c, ok := getQueued(t, s, "o/r", 7)
	if !ok || c.ClaimedAt == nil {
		t.Fatalf("claim not visible: %+v", c)
	}

	// Complete removes the row and records history, atomically.
	if err := s.Complete(ctx, Review{Repo: "o/r", Number: 7, HeadSHA: "sha1", WorkDir: "/tmp/example-workdir-7", Verdict: "APPROVED", Engine: "test", ReviewedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	if _, ok := getQueued(t, s, "o/r", 7); ok {
		t.Error("completed candidate must leave the queue")
	}
	last, ok, err := s.LastOutcome(ctx, "o/r", 7)
	if err != nil || !ok {
		t.Fatalf("history row missing after Complete: ok=%v err=%v", ok, err)
	}
	if last.Verdict != "APPROVED" || last.HeadSHA != "sha1" {
		t.Errorf("history row wrong: %+v", last)
	}

	// Re-enqueue after completion (new commits): plain insert, new SHA.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 7, Type: TypeRefreshed, HeadSHA: "sha2"}); err != nil {
		t.Fatal(err)
	}
	if c, ok := getQueued(t, s, "o/r", 7); !ok || c.HeadSHA != "sha2" || c.ClaimedAt != nil {
		t.Errorf("re-enqueue after completion wrong: ok=%v %+v", ok, c)
	}
}

func TestReorderAppliesEveryPositionTogether(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	for _, number := range []int{1, 2, 3} {
		if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: number, Type: TypeNew, HeadSHA: "sha", DiscoveredAt: time.Now()}); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.Reorder(ctx, []QueuePosition{
		{Repo: "o/r", Number: 3, Position: 1},
		{Repo: "o/r", Number: 1, Position: 2},
		{Repo: "o/r", Number: 2, Position: 3},
	}); err != nil {
		t.Fatal(err)
	}
	queue, err := s.ListQueue(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	got := []int{queue[0].Number, queue[1].Number, queue[2].Number}
	if got[0] != 3 || got[1] != 1 || got[2] != 2 {
		t.Errorf("order = %v, want [3 1 2]", got)
	}
}

// TestListQueueOrderingAndClaimVisibility pins the two contracts ListQueue's
// consumers rely on: the scheduler-order ORDER BY (manual positions first,
// then New before Refreshed, then lowest number) and the fact that claimed
// rows are still returned; availableCandidates and viewQueue both filter
// claims themselves and would silently break if the driver hid them.
func TestListQueueOrderingAndClaimVisibility(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	sweep := func(h int) time.Time { return time.Date(2026, 7, 1, h, 0, 0, 0, time.UTC) }
	rows := []Candidate{
		// #30 was discovered hours before the others: FIFO puts it first even
		// though it is Refreshed and the later sweep found New PRs.
		{Repo: "o/r", Number: 30, Type: TypeRefreshed, HeadSHA: "sha", DiscoveredAt: sweep(9)},
		{Repo: "o/r", Number: 20, Type: TypeNew, HeadSHA: "sha", DiscoveredAt: sweep(12)},
		{Repo: "o/r", Number: 10, Type: TypeNew, HeadSHA: "sha", DiscoveredAt: sweep(12)},
		{Repo: "o/r", Number: 40, Type: TypeRefreshed, HeadSHA: "sha", DiscoveredAt: sweep(12)},
	}
	for _, c := range rows {
		if err := s.Enqueue(ctx, c); err != nil {
			t.Fatal(err)
		}
	}
	// Manual position floats #40 to the very top, across everything.
	if err := s.Reorder(ctx, []QueuePosition{{Repo: "o/r", Number: 40, Position: -1}}); err != nil {
		t.Fatal(err)
	}
	// A claimed row must remain visible.
	mustClaim(t, s, "o/r", 10, time.Now(), "/tmp/example-workdir-10")

	queue, err := s.ListQueue(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	var order []int
	for _, c := range queue {
		order = append(order, c.Number)
	}
	want := []int{40, 30, 10, 20} // promoted, then FIFO by discovery, then new-before-refreshed/number within a sweep
	if len(order) != len(want) {
		t.Fatalf("queue = %v, want %v (claimed rows must not be hidden)", order, want)
	}
	for i := range want {
		if order[i] != want[i] {
			t.Fatalf("queue order = %v, want %v", order, want)
		}
	}
	for _, c := range queue {
		if c.Number == 10 && c.ClaimedAt == nil {
			t.Error("claimed row lost its claim in ListQueue")
		}
	}
}

// TestDequeueRecordsNothing distinguishes the "changed our mind" path from
// Complete: the row vanishes and history stays empty.
func TestDequeueRecordsNothing(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 11, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	if err := s.Dequeue(ctx, "o/r", 11); err != nil {
		t.Fatal(err)
	}
	if _, ok := getQueued(t, s, "o/r", 11); ok {
		t.Error("dequeued row still present")
	}
	if _, ok, _ := s.LastOutcome(ctx, "o/r", 11); ok {
		t.Error("Dequeue must not write history")
	}
}

// TestAbsentRowEdges documents the semantics when the queue row is gone
// (e.g. dequeued between ListQueue and reviewOne): Claim loses the CAS, and
// Complete still records the outcome (an orphan history row is harmless and
// preferable to losing a real review's record).
func TestAbsentRowEdges(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	ok, err := s.Claim(ctx, "o/r", 99, Lease{At: time.Now(), WorkDir: "/tmp/example-workdir-99", Host: "h", PID: 1, StaleAfter: time.Hour})
	if err != nil || ok {
		t.Fatalf("Claim on missing row must lose cleanly, got ok=%v err=%v", ok, err)
	}
	queue, err := s.ListQueue(ctx, "")
	if err != nil || len(queue) != 0 {
		t.Fatalf("Claim must not create rows: %v err=%v", queue, err)
	}

	if err := s.Complete(ctx, Review{Repo: "o/r", Number: 99, HeadSHA: "sha1", Verdict: "COMMENTED", ReviewedAt: time.Now()}); err != nil {
		t.Fatalf("Complete on missing row must not error, got %v", err)
	}
	if last, ok, _ := s.LastOutcome(ctx, "o/r", 99); !ok || last.Verdict != "COMMENTED" {
		t.Errorf("Complete must record history even without a queue row, got ok=%v %+v", ok, last)
	}
}

// TestHostileStringsRoundTrip drives GitHub-controlled strings through the
// real SQL path: quotes and injection shapes must store and read back intact.
func TestHostileStringsRoundTrip(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	title := `fix: O'Brien's "quote" bug'; DROP TABLE queue; --`
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 9, Type: TypeNew, HeadSHA: "sha", Title: title, Author: "o'malley"}); err != nil {
		t.Fatal(err)
	}
	c, ok := getQueued(t, s, "o/r", 9)
	if !ok {
		t.Fatal("candidate missing after hostile insert")
	}
	if c.Title != title || c.Author != "o'malley" {
		t.Errorf("hostile strings corrupted: title=%q author=%q", c.Title, c.Author)
	}
	// And the table is still there.
	if _, err := s.ListQueue(ctx, ""); err != nil {
		t.Errorf("queue table damaged: %v", err)
	}
}

// TestEnqueueSourceEscalation: source only ever escalates to manual. A manual
// add wins over a later discovery sweep (the precheck bypass the user asked
// for must survive), while a discovered row a human re-adds becomes manual.
func TestEnqueueSourceEscalation(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 12, Type: TypeNew, HeadSHA: "sha", Source: SourceDiscovered}); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 12); c.Source != SourceDiscovered {
		t.Fatalf("fresh discovered row source = %q", c.Source)
	}
	// Human re-adds it: escalate.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 12, Type: TypeNew, HeadSHA: "sha", Source: SourceManual}); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 12); c.Source != SourceManual {
		t.Fatalf("manual re-add must escalate source, got %q", c.Source)
	}
	// Discovery sweeps again: must NOT downgrade.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 12, Type: TypeRefreshed, HeadSHA: "sha", Source: SourceDiscovered}); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 12); c.Source != SourceManual {
		t.Fatalf("discovery must not downgrade a manual row, got %q", c.Source)
	}
	// Empty source defaults to discovered.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 13, Type: TypeNew, HeadSHA: "sha"}); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 13); c.Source != SourceDiscovered {
		t.Fatalf("empty source must default to discovered, got %q", c.Source)
	}
}

// TestEnqueueDiscoveredAtFirstSeen: a sweep re-seeing pending work is not a
// new discovery; discovered_at must keep its first-seen value, not track the
// latest sweep.
func TestEnqueueDiscoveredAtFirstSeen(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	first := time.Now().UTC().Truncate(time.Second).Add(-3 * time.Hour)
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 20, Type: TypeNew, HeadSHA: "sha", DiscoveredAt: first}); err != nil {
		t.Fatal(err)
	}
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 20, Type: TypeNew, HeadSHA: "sha", DiscoveredAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	c, _ := getQueued(t, s, "o/r", 20)
	if !c.DiscoveredAt.Equal(first) {
		t.Errorf("discovered_at bumped by re-enqueue: got %v, want %v", c.DiscoveredAt, first)
	}
}

// TestEnqueueKeepsUnmeasuredSizes: discovery measures sizes in a best-effort
// second query, so a sweep whose measurement failed arrives with zeros, and
// must not wipe the figures a previous sweep (or a manual add) stored.
func TestEnqueueKeepsUnmeasuredSizes(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 21, HeadSHA: "sha", Additions: 40, Deletions: 4, ChangedFiles: 2}); err != nil {
		t.Fatal(err)
	}
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 21, HeadSHA: "sha2"}); err != nil {
		t.Fatal(err)
	}
	c, _ := getQueued(t, s, "o/r", 21)
	if c.Additions != 40 || c.Deletions != 4 || c.ChangedFiles != 2 {
		t.Errorf("unmeasured re-enqueue wiped sizes: got +%d -%d %d files", c.Additions, c.Deletions, c.ChangedFiles)
	}

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 21, HeadSHA: "sha3", Additions: 7, Deletions: 1, ChangedFiles: 1}); err != nil {
		t.Fatal(err)
	}
	c, _ = getQueued(t, s, "o/r", 21)
	if c.Additions != 7 || c.Deletions != 1 || c.ChangedFiles != 1 {
		t.Errorf("a new measurement must replace the old: got +%d -%d %d files", c.Additions, c.Deletions, c.ChangedFiles)
	}
}

// TestEnqueueHoldSemantics pins the hold upsert rules: holds merge per NAME,
// a sweep leaves names it does not own alone, the effective ready is the MAX
// across them, a manual enqueue clears them all, and discovery never
// re-imposes one on a manual row.
func TestEnqueueHoldSemantics(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	base := time.Now().UTC().Truncate(time.Second)
	at := func(d time.Duration) time.Time { return base.Add(d) }

	enq := func(holds map[string]time.Time, source string) {
		t.Helper()
		if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 21, Type: TypeNew, HeadSHA: "sha", Holds: holds, Source: source}); err != nil {
			t.Fatal(err)
		}
	}
	row := func() Candidate {
		t.Helper()
		c, ok := getQueued(t, s, "o/r", 21)
		if !ok {
			t.Fatal("row missing")
		}
		return c
	}
	ready := func() (time.Time, string) {
		t.Helper()
		return row().EffectiveReady()
	}

	// Fresh row with a settling hold.
	enq(map[string]time.Time{HoldSettling: at(15 * time.Minute)}, SourceDiscovered)
	if e, r := ready(); !e.Equal(at(15*time.Minute)) || r != HoldSettling {
		t.Fatalf("fresh hold not recorded: ready=%v reason=%q", e, r)
	}
	// A second name joins it, and the later one decides.
	enq(map[string]time.Time{HoldCooldown: at(90 * time.Minute)}, SourceDiscovered)
	if e, r := ready(); !e.Equal(at(90*time.Minute)) || r != HoldCooldown {
		t.Fatalf("later hold must decide: ready=%v reason=%q", e, r)
	}
	// Rewriting one name earlier cannot release another that is still live:
	// this is the MAX rule, and the reason a release is per name.
	enq(map[string]time.Time{HoldSettling: at(5 * time.Minute)}, SourceDiscovered)
	if e, r := ready(); !e.Equal(at(90*time.Minute)) || r != HoldCooldown {
		t.Fatalf("rewriting settling must not shrink the row: ready=%v reason=%q", e, r)
	}
	// A hold-free sweep must not clear an existing hold either.
	enq(nil, SourceDiscovered)
	if e, _ := ready(); !e.Equal(at(90 * time.Minute)) {
		t.Fatalf("hold-free sweep must keep the hold: ready=%v", e)
	}
	// THE regression this model exists for: a sweep rewrites only the names it
	// owns. A hold set by anything else survives untouched. Under the old
	// single-column form this was impossible to express, so a sweep cleared
	// whatever it did not know about.
	if err := s.SetHolds(ctx, "o/r", 21, map[string]time.Time{HoldEditing: at(3 * time.Hour)}); err != nil {
		t.Fatal(err)
	}
	enq(map[string]time.Time{HoldSettling: at(20 * time.Minute)}, SourceDiscovered)
	c := row()
	if got := c.Holds[HoldEditing]; !got.Equal(at(3 * time.Hour)) {
		t.Fatalf("a sweep must not disturb a hold it does not own: editing=%v, holds=%v", got, c.Holds)
	}
	if e, r := ready(); !e.Equal(at(3*time.Hour)) || r != HoldEditing {
		t.Fatalf("ready=%v reason=%q, want the editing hold to decide", e, r)
	}
	// Releasing one name leaves the others standing.
	if err := s.ClearHolds(ctx, "o/r", 21, HoldEditing); err != nil {
		t.Fatal(err)
	}
	if e, r := ready(); !e.Equal(at(90*time.Minute)) || r != HoldCooldown {
		t.Fatalf("releasing editing must expose the cooldown, not clear it: ready=%v reason=%q", e, r)
	}
	// The manual arm must be name-scoped too. A dashboard add makes the row
	// manual FOREVER, so a wholesale clear here means every later sweep wipes
	// whatever the author is holding — the same failure the per-name merge
	// exists to prevent, on the commonest path there is.
	if err := s.SetHolds(ctx, "o/r", 21, map[string]time.Time{HoldEditing: at(3 * time.Hour)}); err != nil {
		t.Fatal(err)
	}
	enq(nil, SourceManual)
	if got := row().Holds[HoldEditing]; !got.Equal(at(3 * time.Hour)) {
		t.Fatalf("a manual add must not clear a hold it does not own: editing=%v, holds=%v", got, row().Holds)
	}
	// ...and a later sweep over that now-manual row must not either.
	enq(map[string]time.Time{HoldSettling: at(20 * time.Minute)}, SourceDiscovered)
	if got := row().Holds[HoldEditing]; !got.Equal(at(3 * time.Hour)) {
		t.Fatalf("a sweep over a manual row must not clear a foreign hold: editing=%v, holds=%v", got, row().Holds)
	}
	if err := s.ClearHolds(ctx, "o/r", 21, HoldEditing); err != nil {
		t.Fatal(err)
	}

	// A manual enqueue clears the holds it DOES own.
	enq(nil, SourceManual)
	if e, r := ready(); !e.IsZero() || r != "" {
		t.Fatalf("manual enqueue must clear every hold: ready=%v reason=%q", e, r)
	}
	// Discovery must never re-impose a hold on a manual row.
	enq(map[string]time.Time{HoldCooldown: at(2 * time.Hour)}, SourceDiscovered)
	if e, r := ready(); !e.IsZero() || r != "" {
		t.Fatalf("discovery must not hold a manual row: ready=%v reason=%q", e, r)
	}
}

// TestClaimCAS pins the compare-and-swap lease: a live claim cannot be
// stolen, a stale one can, host+pid are recorded for reconciliation, and
// its holder can release it.
func TestClaimCAS(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 30, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	lease := func(at time.Time, pid int) Lease {
		return Lease{At: at, WorkDir: "/tmp/example-workdir-30", Host: "host-a", PID: pid, StaleAfter: 2 * time.Hour}
	}

	// First claim wins and records its identity.
	if ok, err := s.Claim(ctx, "o/r", 30, lease(now, 100)); err != nil || !ok {
		t.Fatalf("first claim must win: ok=%v err=%v", ok, err)
	}
	c, _ := getQueued(t, s, "o/r", 30)
	if c.ClaimHost != "host-a" || c.ClaimPID != 100 {
		t.Errorf("claim identity not recorded: %+v", c)
	}

	// A second claimant loses while the lease is live, and must not clobber
	// the holder's identity.
	if ok, err := s.Claim(ctx, "o/r", 30, lease(now.Add(time.Minute), 200)); err != nil || ok {
		t.Fatalf("live lease must not be stolen: ok=%v err=%v", ok, err)
	}
	if c, _ := getQueued(t, s, "o/r", 30); c.ClaimPID != 100 {
		t.Errorf("losing claim overwrote the holder: %+v", c)
	}

	// Once stale (older than StaleAfter), the claim is reclaimable.
	if ok, err := s.Claim(ctx, "o/r", 30, lease(now.Add(3*time.Hour), 200)); err != nil || !ok {
		t.Fatalf("stale lease must be reclaimable: ok=%v err=%v", ok, err)
	}
	if c, _ := getQueued(t, s, "o/r", 30); c.ClaimPID != 200 {
		t.Errorf("reclaim must record the new holder: %+v", c)
	}

	// Its holder releases the row entirely.
	if err := s.ReleaseClaim(ctx, "o/r", 30, "/tmp/example-workdir-30", nil); err != nil {
		t.Fatal(err)
	}
	if c, _ := getQueued(t, s, "o/r", 30); c.ClaimedAt != nil || c.ClaimHost != "" || c.ClaimPID != 0 {
		t.Errorf("ReleaseClaim must clear the whole lease: %+v", c)
	}
}

// TestReleaseClaimHoldsTheRow: a retry's hold lands with the release, beside
// whatever else was holding the row.
func TestReleaseClaimHoldsTheRow(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	now := time.Now().UTC().Truncate(time.Second)
	editing, retry := now.Add(time.Minute), now.Add(time.Hour)

	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 31, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	if err := s.SetHolds(ctx, "o/r", 31, map[string]time.Time{HoldEditing: editing}); err != nil {
		t.Fatal(err)
	}
	mustClaim(t, s, "o/r", 31, now, "/work/ours")
	if err := s.ReleaseClaim(ctx, "o/r", 31, "/work/ours", map[string]time.Time{HoldRetry: retry}); err != nil {
		t.Fatal(err)
	}
	c, _ := getQueued(t, s, "o/r", 31)
	if c.ClaimedAt != nil || !c.Holds[HoldRetry].Equal(retry) || !c.Holds[HoldEditing].Equal(editing) {
		t.Errorf("want the claim gone and both holds standing: %+v", c)
	}
	if c.WorkDir != "/work/ours" {
		t.Errorf("work_dir = %q: the next attempt needs it to resume", c.WorkDir)
	}
}

// TestTakenOverClaimIsLeftAlone: a review that outran its lease finds the row
// claimed by another worker. Nothing it does on the way out may touch that
// claim, or a third worker could start on a PR already being reviewed.
func TestTakenOverClaimIsLeftAlone(t *testing.T) {
	ctx := context.Background()
	started := time.Now().UTC().Truncate(time.Second).Add(-3 * time.Hour)
	complete := func(head string) func(Store) error {
		return func(s Store) error {
			return s.Complete(ctx, Review{Repo: "o/r", Number: 32, HeadSHA: head, WorkDir: "/work/late", Verdict: VerdictCommented, ReviewedAt: time.Now()})
		}
	}
	for name, tc := range map[string]struct {
		leave    func(Store) error
		recorded bool
	}{
		"completing at the queued head": {complete("sha1"), true},
		"completing at an older head":   {complete("sha0"), true},
		"releasing for a retry": {func(s Store) error {
			return s.ReleaseClaim(ctx, "o/r", 32, "/work/late", map[string]time.Time{HoldRetry: time.Now().Add(time.Hour)})
		}, false},
	} {
		t.Run(name, func(t *testing.T) {
			s := newTestStore(t)
			if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 32, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
				t.Fatal(err)
			}
			mustClaim(t, s, "o/r", 32, started, "/work/late")
			mustClaim(t, s, "o/r", 32, started.Add(3*time.Hour), "/work/holder")

			if err := tc.leave(s); err != nil {
				t.Fatal(err)
			}
			c, queued := getQueued(t, s, "o/r", 32)
			if !queued || c.ClaimedAt == nil || c.ClaimHost == "" || c.WorkDir != "/work/holder" || len(c.Holds) != 0 {
				t.Errorf("the other worker's row must be untouched: queued=%v %+v", queued, c)
			}
			if _, ok, err := s.LastOutcome(ctx, "o/r", 32); err != nil || ok != tc.recorded {
				t.Errorf("recorded = %v (err %v), want %v: a review that happened keeps its record", ok, err, tc.recorded)
			}

			// The holder's own completion still retires it.
			if err := s.Complete(ctx, Review{Repo: "o/r", Number: 32, HeadSHA: "sha1", WorkDir: "/work/holder", Verdict: VerdictCommented, ReviewedAt: time.Now()}); err != nil {
				t.Fatal(err)
			}
			if _, queued := getQueued(t, s, "o/r", 32); queued {
				t.Error("the holder must be able to retire its row")
			}
		})
	}
}

// TestCompleteRetiresAnUnclaimedRow: a workspace left on the row by an earlier
// attempt is not a claim, so it must not keep the row from being retired.
func TestCompleteRetiresAnUnclaimedRow(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 33, Type: TypeNew, HeadSHA: "sha1"}); err != nil {
		t.Fatal(err)
	}
	mustClaim(t, s, "o/r", 33, time.Now(), "/work/earlier")
	if err := s.ReleaseClaim(ctx, "o/r", 33, "/work/earlier", nil); err != nil {
		t.Fatal(err)
	}
	if err := s.Complete(ctx, Review{Repo: "o/r", Number: 33, HeadSHA: "sha1", WorkDir: "/work/late", Verdict: VerdictCommented, ReviewedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	if _, queued := getQueued(t, s, "o/r", 33); queued {
		t.Error("nobody holds this row, so its review must retire it")
	}
}

func TestPromote(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	eligible := time.Now().UTC().Truncate(time.Second).Add(time.Hour)
	// Two holds of different kinds: "review now" must lift both, or the button
	// would sometimes do nothing.
	if err := s.Enqueue(ctx, Candidate{Repo: "o/r", Number: 22, Type: TypeNew, HeadSHA: "sha", Source: SourceDiscovered,
		Holds: map[string]time.Time{HoldCooldown: eligible, HoldEditing: eligible.Add(time.Hour)}}); err != nil {
		t.Fatal(err)
	}
	if err := s.Promote(ctx, "o/r", 22); err != nil {
		t.Fatal(err)
	}
	c, ok := getQueued(t, s, "o/r", 22)
	if !ok {
		t.Fatal("row missing after promote")
	}
	if c.QueuePos != -1 || len(c.Holds) != 0 || c.Source != SourceManual {
		t.Errorf("promote must float, clear every hold, and escalate: %+v", c)
	}
}
