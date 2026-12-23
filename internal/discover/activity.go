package discover

import (
	"context"
	"fmt"
	"time"
)

// humanActivityQuery asks for the timestamps of everything a person can say on
// a PR: issue comments, review submissions, and inline review-thread comments.
// Bodies are deliberately not fetched. Discovery only needs to know THAT the
// conversation moved; deciding whether the move is material is the reviewing
// skill's job, and it has its own content fingerprints for that.
const humanActivityQuery = `
query($owner:String!,$repo:String!,$number:Int!){
  repository(owner:$owner,name:$repo){
    pullRequest(number:$number){
      comments(last:100){nodes{createdAt author{login __typename}}}
      reviews(last:100){nodes{createdAt author{login __typename}}}
      reviewThreads(last:100){nodes{comments(last:100){nodes{createdAt author{login __typename}}}}}
    }
  }
}`

// ghGraphQLActor is the author shape returned by humanActivityQuery. It is
// separate from ghActor because only the GraphQL surface carries __typename,
// which is the one reliable bot/human split GitHub offers: the REST and
// `gh pr view` shapes report is_bot as null for bots and humans alike.
type ghGraphQLActor struct {
	Login    string `json:"login"`
	Typename string `json:"__typename"`
}

type ghActivityNode struct {
	CreatedAt time.Time      `json:"createdAt"`
	Author    ghGraphQLActor `json:"author"`
}

// ghActivityThread is one inline review thread. Named rather than inlined so
// tests can build one: the reply-in-a-thread case is exactly what the old
// fingerprint could not see, so it needs to be easy to write a test for.
type ghActivityThread struct {
	Comments struct {
		Nodes []ghActivityNode `json:"nodes"`
	} `json:"comments"`
}

type ghActivityResp struct {
	Data struct {
		Repository struct {
			PullRequest struct {
				Comments struct {
					Nodes []ghActivityNode `json:"nodes"`
				} `json:"comments"`
				Reviews struct {
					Nodes []ghActivityNode `json:"nodes"`
				} `json:"reviews"`
				ReviewThreads struct {
					Nodes []ghActivityThread `json:"nodes"`
				} `json:"reviewThreads"`
			} `json:"pullRequest"`
		} `json:"repository"`
	} `json:"data"`
}

// LastHumanActivity returns the most recent time a person other than selfLogin
// said something on the PR. Zero time means nobody has. Bots are excluded by
// typename, and selfLogin is excluded by login so our own posted review never
// reads as somebody responding to it.
func LastHumanActivity(ctx context.Context, repo string, number int, selfLogin string) (time.Time, error) {
	resp, err := ghGraphQL[ghActivityResp](ctx, repo, fmt.Sprintf("human activity for %s#%d", repo, number),
		humanActivityQuery, "-F", fmt.Sprintf("number=%d", number))
	if err != nil {
		return time.Time{}, err
	}
	return latestHumanActivity(resp, selfLogin), nil
}

// latestHumanActivity is the pure reduction over a fetched activity response,
// extracted so the two exclusions that matter can be table-tested without gh:
// bots (they comment constantly and none of it is a reason to review again) and
// ourselves (our own review is not somebody responding to our review).
func latestHumanActivity(resp ghActivityResp, selfLogin string) time.Time {
	pr := resp.Data.Repository.PullRequest
	var latest time.Time
	consider := func(nodes []ghActivityNode) {
		for _, n := range nodes {
			if n.Author.Typename != "User" || sameLogin(n.Author.Login, selfLogin) {
				continue
			}
			if n.CreatedAt.After(latest) {
				latest = n.CreatedAt
			}
		}
	}
	consider(pr.Comments.Nodes)
	consider(pr.Reviews.Nodes)
	for _, t := range pr.ReviewThreads.Nodes {
		consider(t.Comments.Nodes)
	}
	return latest
}
