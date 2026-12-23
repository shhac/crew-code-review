package discover

import (
	"testing"
	"time"
)

// TestLatestHumanActivity pins the two exclusions the Discussion trigger rests
// on. Bots comment constantly and none of it is a reason to look again; our own
// review is not somebody responding to our review.
func TestLatestHumanActivity(t *testing.T) {
	base := fixedNow()
	at := func(d time.Duration, login, typename string) ghActivityNode {
		return ghActivityNode{CreatedAt: base.Add(d), Author: ghGraphQLActor{Login: login, Typename: typename}}
	}
	var resp ghActivityResp
	pr := &resp.Data.Repository.PullRequest
	pr.Comments.Nodes = []ghActivityNode{at(-4*time.Hour, "human", "User")}
	pr.Reviews.Nodes = []ghActivityNode{
		at(-1*time.Minute, "us", "User"),       // our own review: excluded
		at(-2*time.Minute, "deploybot", "Bot"), // bot: excluded
	}
	got := latestHumanActivity(resp, "us")
	if want := base.Add(-4 * time.Hour); !got.Equal(want) {
		t.Errorf("latestHumanActivity = %v, want %v (the human comment, not our review or the bot)", got, want)
	}

	// A reply in a thread is the case the old fingerprint could not see at all.
	var thread ghActivityThread
	thread.Comments.Nodes = []ghActivityNode{at(-30*time.Minute, "human", "User")}
	pr.ReviewThreads.Nodes = append(pr.ReviewThreads.Nodes, thread)
	if got, want := latestHumanActivity(resp, "us"), base.Add(-30*time.Minute); !got.Equal(want) {
		t.Errorf("latestHumanActivity = %v, want the thread reply at %v", got, want)
	}
}

// Our own review is ours whatever case the configured gh_user was typed in;
// counting it as human activity would re-queue a Discussion review of a PR
// for nothing but our own post.
func TestLatestHumanActivityExcludesUsInAnyCase(t *testing.T) {
	base := fixedNow()
	var resp ghActivityResp
	resp.Data.Repository.PullRequest.Reviews.Nodes = []ghActivityNode{
		{CreatedAt: base.Add(-time.Minute), Author: ghGraphQLActor{Login: "review-bot", Typename: "User"}},
	}
	if got := latestHumanActivity(resp, "Review-Bot"); !got.IsZero() {
		t.Errorf("latestHumanActivity = %v, want our own review excluded despite the casing", got)
	}
}

// TestLatestHumanActivityEmpty: nobody has said anything, which must read as
// the zero time rather than "now".
func TestLatestHumanActivityEmpty(t *testing.T) {
	if got := latestHumanActivity(ghActivityResp{}, "us"); !got.IsZero() {
		t.Errorf("latestHumanActivity on an empty response = %v, want zero", got)
	}
}
