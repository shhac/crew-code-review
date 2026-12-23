package dashboard

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/shhac/crew-code-review/internal/config"
)

// One bad moment for gh must not cost the operator their rights until the
// daemon is restarted, which is what remembering the failure did.
func TestOperatorIsRecognisedOnceGHRecovers(t *testing.T) {
	now := time.Now()
	calls := 0
	s := NewServer(Deps{
		Store:              queuedPR(),
		Config:             func() config.Config { return config.Config{} },
		TrustProxyIdentity: true,
		Names:              testNames,
		GHUser: func(context.Context) (string, error) {
			calls++
			if calls == 1 {
				return "", errors.New("gh: connection reset")
			}
			return "paul-gh", nil
		},
	})
	s.ghLogin.now = func() time.Time { return now }
	state := func() string {
		r := httptest.NewRequest(http.MethodGet, "/api/viewer", nil)
		r.RemoteAddr = "127.0.0.1:5555"
		r.Header.Set(tailscaleLoginHeader, "paul@example.com")
		_, resp := serveRequestJSON[viewerResp](t, s.Handler(), r)
		return string(resp.State)
	}

	if got := state(); got != string(viewerAuthor) {
		t.Fatalf("while gh fails: %q, want %q", got, viewerAuthor)
	}
	if state(); calls != 1 {
		t.Errorf("gh ran %d times within the retry delay, want 1", calls)
	}
	now = now.Add(ghLoginRetry)
	if got := state(); got != string(viewerOperator) {
		t.Errorf("once gh answers: %q, want %q", got, viewerOperator)
	}
	now = now.Add(24 * time.Hour)
	if state(); calls != 2 {
		t.Errorf("gh ran %d times, want no more once the login is known", calls)
	}
}

func TestGHLoginOutlivesTheRequestThatAsked(t *testing.T) {
	g := ghLogin{now: time.Now, fetch: func(ctx context.Context) (string, error) {
		if _, bounded := ctx.Deadline(); !bounded {
			t.Error("a lookup detached from its request needs a deadline of its own")
		}
		return "paul-gh", ctx.Err()
	}}
	gone, cancel := context.WithCancel(context.Background())
	cancel()
	if got := g.get(gone); got != "paul-gh" {
		t.Errorf("login = %q, want it learned although the browser navigated away", got)
	}
}

func TestGHLoginIsLookedUpOnceBetweenConcurrentRequests(t *testing.T) {
	calls := 0 // unsynchronised on purpose: the race detector checks the lock
	g := ghLogin{now: time.Now, fetch: func(context.Context) (string, error) {
		calls++
		return "paul-gh", nil
	}}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			if got := g.get(context.Background()); got != "paul-gh" {
				t.Errorf("login = %q", got)
			}
		})
	}
	wg.Wait()
	if calls != 1 {
		t.Errorf("gh ran %d times, want 1", calls)
	}
}
