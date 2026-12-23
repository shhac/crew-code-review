package dashboard

import (
	"context"
	"sync"
	"time"
)

const (
	// ghLoginTimeout bounds one lookup, which the request asking waits for.
	ghLoginTimeout = 5 * time.Second
	// ghLoginRetry is how long a failure stands. The page asks who is viewing
	// on every load and poll, so without it a gh that is logged out or offline
	// would be run, and waited for, on each of them.
	ghLoginRetry = time.Minute
)

// ghLogin remembers the login the gh CLI acts as. A login once learned is kept
// for the life of the daemon; a failure is only kept for ghLoginRetry, because
// it decides whether the operator is recognised at all.
type ghLogin struct {
	fetch func(ctx context.Context) (string, error)
	now   func() time.Time

	mu      sync.Mutex // held across fetch, so concurrent requests share one
	login   string
	retryAt time.Time
}

// get returns the login, or "" while it cannot be learned. The lookup outlives
// the request that started it: its answer is for every later one too, and a
// browser that navigates away must not turn it into a failure.
func (g *ghLogin) get(ctx context.Context) string {
	if g.fetch == nil {
		return ""
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.login != "" || g.now().Before(g.retryAt) {
		return g.login
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ghLoginTimeout)
	defer cancel()
	login, err := g.fetch(ctx)
	if err != nil || login == "" {
		g.retryAt = g.now().Add(ghLoginRetry)
		return ""
	}
	g.login = login
	return login
}
