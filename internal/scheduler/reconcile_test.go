package scheduler

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"testing"
	"time"

	"github.com/shhac/crew-code-review/internal/review"
	"github.com/shhac/crew-code-review/internal/store"
)

// TestReconcile pins the crash-recovery boundary: only THIS host's dead-pid
// leftovers are released; live pids (a sibling instance mid-review) and
// other hosts' state are untouched.
func TestReconcile(t *testing.T) {
	host, err := os.Hostname()
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	fs := &fakeDispatchStore{
		queue: []store.Candidate{
			{Repo: "o/r", Number: 1, ClaimedAt: &now, ClaimHost: host, ClaimPID: 111},        // dead → release
			{Repo: "o/r", Number: 2, ClaimedAt: &now, ClaimHost: host, ClaimPID: 222},        // alive → keep
			{Repo: "o/r", Number: 3, ClaimedAt: &now, ClaimHost: "elsewhere", ClaimPID: 111}, // other host → keep
			{Repo: "o/r", Number: 4}, // unclaimed → keep
			{Repo: "o/r", Number: 5, ClaimedAt: &now, ClaimHost: host, ClaimPID: 0}, // pre-tracking pid 0... host matches, pid dead → release
		},
	}
	s := newScheduler(Deps{
		Store:    fs,
		GHUser:   "u",
		PIDAlive: func(pid int) bool { return pid == 222 },
	})

	if err := s.Reconcile(context.Background()); err != nil {
		t.Fatal(err)
	}
	// Every released claim leaves a record. Without one the interruption is
	// invisible: no history row, and a work_dir the next claim overwrites, so
	// the transcript of a review that may have spent minutes and dollars is
	// unreachable.
	if len(fs.appended) != 2 {
		t.Fatalf("abandoned records = %d, want one per released claim", len(fs.appended))
	}
	for _, r := range fs.appended {
		// ERROR is deliberately not a "real" verdict, so the abandoned attempt
		// cannot pass for a review that happened and the PR stays eligible.
		if r.Verdict != store.VerdictError || store.IsRealVerdict(r.Verdict) {
			t.Errorf("abandoned record = %q, want a non-real ERROR verdict", r.Verdict)
		}
		if r.Engine != store.EngineAbandoned {
			t.Errorf("engine = %q, want %q rather than a guess at which engine ran", r.Engine, store.EngineAbandoned)
		}
	}
	if len(fs.cleared) != 2 || fs.cleared[0] != 1 || fs.cleared[1] != 5 {
		t.Errorf("cleared claims = %v, want [1 5]", fs.cleared)
	}
}

// TestCrashThenErrorKeepsThePR walks the sequence that used to lose a PR: the
// daemon dies mid-review, the next one releases it, and the retried review
// hits one engine error. Only a second engine error may retire it.
func TestCrashThenErrorKeepsThePR(t *testing.T) {
	now := time.Now()
	c := store.Candidate{Repo: "o/r", Number: 5, HeadSHA: "sha1", ClaimedAt: &now, ClaimHost: hostname(), ClaimPID: 111}
	fs := &fakeDispatchStore{queue: []store.Candidate{c}}
	fe := &fakeEngine{verdict: review.Verdict{Decision: review.DecisionError}, err: errors.New("rate limited")}
	s := newScheduler(Deps{Store: fs, NewEngine: fixedEngine(fe), PIDAlive: func(int) bool { return false }})

	if err := s.Reconcile(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := reviewOne(s, fe, c); err == nil {
		t.Fatal("engine error must propagate")
	}
	if len(fs.completed) != 0 || len(fs.queue) != 1 {
		t.Fatalf("one crash and one error must not retire the PR: completed=%+v", fs.completed)
	}

	if err := reviewOne(s, fe, c); err == nil {
		t.Fatal("engine error must propagate")
	}
	if len(fs.completed) != 1 || len(fs.queue) != 0 {
		t.Errorf("the engine's second error is still the last: completed=%+v", fs.completed)
	}
}

// TestReconcileBoundsACrashLoop: a review that takes the daemon down with it
// would be claimed, paid for and abandoned again on every restart. The third
// in a row at one revision retires the PR; new code starts the count again.
func TestReconcileBoundsACrashLoop(t *testing.T) {
	now := time.Now()
	abandonedAt := func(sha string) store.Review {
		return store.Review{HeadSHA: sha, Verdict: store.VerdictError, Engine: store.EngineAbandoned}
	}
	for name, tc := range map[string]struct {
		past    []store.Review
		retired bool
	}{
		"first":                         {nil, false},
		"second":                        {[]store.Review{abandonedAt("sha1")}, false},
		"third":                         {[]store.Review{abandonedAt("sha1"), abandonedAt("sha1")}, true},
		"third, but of an older commit": {[]store.Review{abandonedAt("sha0"), abandonedAt("sha0")}, false},
		"not in a row": {[]store.Review{
			abandonedAt("sha1"), abandonedAt("sha1"), {HeadSHA: "sha1", Verdict: store.VerdictCommented},
		}, false},
	} {
		t.Run(name, func(t *testing.T) {
			fs := &fakeDispatchStore{queue: []store.Candidate{
				{Repo: "o/r", Number: 5, HeadSHA: "sha1", WorkDir: "/work/5", ClaimedAt: &now, ClaimHost: hostname(), ClaimPID: 111},
			}}
			fs.past = tc.past
			s := newScheduler(Deps{Store: fs, PIDAlive: func(int) bool { return false }})
			if err := s.Reconcile(context.Background()); err != nil {
				t.Fatal(err)
			}
			if tc.retired {
				if len(fs.completed) != 1 || len(fs.appended) != 0 {
					t.Fatalf("want the row retired: completed=%+v appended=%+v", fs.completed, fs.appended)
				}
				if r := fs.completed[0]; r.Engine != store.EngineAbandoned || r.WorkDir != "/work/5" {
					t.Errorf("the last attempt's record = %+v, want it abandoned with its workspace", r)
				}
				return
			}
			if len(fs.completed) != 0 || len(fs.appended) != 1 || len(fs.cleared) != 1 {
				t.Errorf("want the row released: completed=%+v appended=%+v cleared=%v", fs.completed, fs.appended, fs.cleared)
			}
		})
	}
}

// TestPIDAlive covers the production probe TestReconcile swaps out. Getting it
// wrong either way is costly: calling a live pid dead releases a sibling's
// in-flight claim, and calling a dead one alive parks a crashed review for the
// whole lease window.
func TestPIDAlive(t *testing.T) {
	if !pidAlive(os.Getpid()) {
		t.Error("this process is alive")
	}
	for _, pid := range []int{0, -1} {
		if pidAlive(pid) {
			t.Errorf("pidAlive(%d) = true, want missing data to read as dead", pid)
		}
	}

	// A child that has exited AND been reaped: a pid that was real a moment
	// ago, which is exactly what a crashed daemon leaves on its claims. The
	// child is this test binary running no tests, so nothing outside the Go
	// toolchain is assumed to exist.
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	child := exec.Command(self, "-test.run=^$")
	if err := child.Run(); err != nil {
		t.Fatal(err)
	}
	if pidAlive(child.Process.Pid) {
		t.Errorf("pidAlive(%d) = true for a child that has exited and been waited on", child.Process.Pid)
	}
}
