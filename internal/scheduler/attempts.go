package scheduler

import (
	"context"

	"github.com/shhac/crew-code-review/internal/store"
)

// maxAbandoned is how many times in a row a daemon may die during the review
// of one revision before that PR is retired. Restarting the daemon is ordinary
// and must never cost a PR its review, so one interruption, or a second soon
// after, is always picked up again. But a review that itself brings the daemon
// down would be paid for on every restart, for ever, so the third retires it.
const maxAbandoned = 3

// attemptsRead is how far back failedAttempts looks. Both limits above are
// reached within a handful of rows; the rest is room for a PR re-added by hand
// after being retired.
const attemptsRead = 20

// attempts counts the failures at the end of a PR's history, apart by whose
// they were: errors are the engine failing, abandoned is the daemon dying
// under it. They are bounded separately because a crash says nothing about
// whether the engine would have succeeded.
type attempts struct {
	errors    int
	abandoned int
}

// failedAttempts counts the unbroken run of failures at c's current revision.
func (s *Scheduler) failedAttempts(ctx context.Context, c store.Candidate) (attempts, error) {
	recent, err := s.store.RecentOutcomes(ctx, c.Repo, c.Number, attemptsRead)
	if err != nil {
		return attempts{}, err
	}
	return countFailures(recent, c.HeadSHA), nil
}

// countFailures reads newest-first history up to the first outcome that is not
// a failure at head: a review that worked, or new code, starts the count again.
func countFailures(recent []store.Review, head string) attempts {
	var n attempts
	for _, r := range recent {
		if r.HeadSHA != head || r.Verdict != store.VerdictError {
			return n
		}
		if r.Engine == store.EngineAbandoned {
			n.abandoned++
			continue
		}
		n.errors++
	}
	return n
}
