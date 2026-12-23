//go:build integration

package store

import (
	"context"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

// newTestStore opens a fresh DuckDB store in a temp dir. Skips when the
// duckdb CLI isn't installed (CI runs unit tests only).
func newTestStore(t *testing.T) Store {
	t.Helper()
	if _, err := exec.LookPath("duckdb"); err != nil {
		t.Skip("duckdb CLI not on PATH")
	}
	s, err := Open("duckdb", filepath.Join(t.TempDir(), "test.duckdb"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	if err := s.Init(context.Background()); err != nil {
		t.Fatal(err)
	}
	return s
}

// mustClaim claims a row with a fresh test lease, failing the test if the
// compare-and-swap loses: for tests where the claim is setup, not the
// subject.
func mustClaim(t *testing.T, s Store, repo string, number int, at time.Time, workDir string) {
	t.Helper()
	ok, err := s.Claim(context.Background(), repo, number, Lease{
		At: at, WorkDir: workDir, Host: "test-host", PID: 4242, StaleAfter: 2 * time.Hour,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatalf("claim of %s#%d unexpectedly lost", repo, number)
	}
}

// getQueued finds one queue row through QueuedPR, deliberately: that is the
// statement the steering authorisation ladder reads through (both its
// existence rung and its claim rung), and routing every caller here covers it
// across the whole suite. Reading through ListQueue instead left the
// single-row SQL untested, where a narrowed select could have dropped
// claimed_at and silently deleted the claim rung.
func getQueued(t *testing.T, s Store, repo string, number int) (Candidate, bool) {
	t.Helper()
	c, ok, err := s.QueuedPR(context.Background(), repo, number)
	if err != nil {
		t.Fatal(err)
	}
	return c, ok
}
