package cli

import (
	"context"
	"testing"

	"github.com/shhac/crew-code-review/internal/config"
)

// A configured gh_user is the answer, not a hint: it must win without asking
// gh, which may be logged in as somebody else or not at all.
func TestResolveGHUserPrefersConfig(t *testing.T) {
	warned := false
	got := resolveGHUser(context.Background(), config.Config{GHUser: "reviewer-bot"}, func(string, string) { warned = true })
	if got != "reviewer-bot" || warned {
		t.Errorf("resolveGHUser = %q (warned %v), want the configured login and no warning", got, warned)
	}
}
