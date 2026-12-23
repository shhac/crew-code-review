//go:build integration

package store

import (
	"context"
	"testing"

	"github.com/shhac/crew-code-review/internal/config"
)

// TestAuthorGroup covers the store half of the policy cascade: which roster
// row applies to an author on a repo. The precedence lives in the query, so
// this is where "exact repo beats wildcard" is pinned.
func TestAuthorGroup(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(s.SetAuthorGroup(ctx, Author{Repo: "org/repo-a", GitHubHandle: "Alice", Group: "core"}))
	must(s.SetAuthorGroup(ctx, Author{Repo: WildcardRepo, GitHubHandle: "bob", Group: "outsider"}))
	// Bob is an outsider everywhere EXCEPT repo-a, where a specific row wins.
	must(s.SetAuthorGroup(ctx, Author{Repo: "org/repo-a", GitHubHandle: "bob", Group: "core"}))

	cases := []struct {
		name, repo, handle string
		want               config.Membership
	}{
		{"exact repo match", "org/repo-a", "Alice", config.Membership{Group: "core", Repo: "org/repo-a"}},
		{"case-insensitive handle", "org/repo-a", "alice", config.Membership{Group: "core", Repo: "org/repo-a"}},
		{"a repo row does not leak to another repo", "org/repo-b", "alice", config.Membership{}},
		{"wildcard applies everywhere else", "org/repo-b", "bob", config.Membership{Group: "outsider", Repo: WildcardRepo}},
		{"exact repo beats the wildcard row", "org/repo-a", "BOB", config.Membership{Group: "core", Repo: "org/repo-a"}},
		{"unknown author is unlisted", "org/repo-a", "mallory", config.Membership{}},
		{"empty handle is unlisted", "org/repo-a", "", config.Membership{}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := s.AuthorGroup(ctx, tc.repo, tc.handle)
			if err != nil {
				t.Fatal(err)
			}
			if got != tc.want {
				t.Errorf("AuthorGroup(%q, %q) = %+v, want %+v", tc.repo, tc.handle, got, tc.want)
			}
		})
	}

	// Removal drops the author back to unlisted.
	must(s.RemoveAuthor(ctx, WildcardRepo, "BOB")) // case-insensitive delete
	if got, _ := s.AuthorGroup(ctx, "org/repo-b", "bob"); got.Group != "" {
		t.Errorf("bob should be unlisted on repo-b after removal, got %+v", got)
	}

	// SetAuthorGroup upserts metadata and the group without duplicating rows.
	must(s.SetAuthorGroup(ctx, Author{Repo: "org/repo-a", GitHubHandle: "Alice", Group: "outsider", Name: "Alice A"}))
	authors, err := s.ListAuthors(ctx, "org/repo-a", "")
	if err != nil {
		t.Fatal(err)
	}
	if len(authors) != 2 {
		t.Fatalf("expected the two repo-a rows, got %+v", authors)
	}
	for _, a := range authors {
		if a.GitHubHandle == "Alice" && (a.Name != "Alice A" || a.Group != "outsider") {
			t.Errorf("upsert did not update the row: %+v", a)
		}
	}

	// Listing narrows by group as well as repo.
	core, err := s.ListAuthors(ctx, "", "core")
	if err != nil {
		t.Fatal(err)
	}
	if len(core) != 1 || core[0].GitHubHandle != "bob" {
		t.Errorf("group filter should leave only bob@org/repo-a, got %+v", core)
	}
}

// TestListAuthorsAlphabetical: the list is about authors, so it comes
// back alphabetical by handle, case-insensitively (DuckDB's raw TEXT order
// would put "Zed" before "alice"), with repo as the tiebreak.
func TestListAuthorsAlphabetical(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	for _, a := range []Author{
		{Repo: "org/b", GitHubHandle: "Zed", Group: "core"},
		{Repo: "org/a", GitHubHandle: "alice", Group: "core"},
		{Repo: WildcardRepo, GitHubHandle: "Bob", Group: "core"},
		{Repo: "org/a", GitHubHandle: "Bob", Group: "core"},
	} {
		if err := s.SetAuthorGroup(ctx, a); err != nil {
			t.Fatal(err)
		}
	}
	authors, err := s.ListAuthors(ctx, "", "")
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, a := range authors {
		got = append(got, a.GitHubHandle+"@"+a.Repo)
	}
	want := []string{"alice@org/a", "Bob@*", "Bob@org/a", "Zed@org/b"}
	for i := range want {
		if i >= len(got) || got[i] != want[i] {
			t.Fatalf("authors order = %v, want %v", got, want)
		}
	}
}

// TestAuthorGroupMatchesRepoCaseInsensitively: GitHub treats repo names as
// case-insensitive and every other comparison in this codebase follows suit
// (config.RepoMatches, lookupRepo, WatchesRepo, AuthorScopedRepo). The roster
// queries lowered the handle but compared the repo exactly, so a row written
// as "Org/Repo" was invisible to a lookup for "org/repo" and the author fell
// through to authors.unlisted instead: a silent policy change, in the
// direction of quietly losing an approve-level group.
func TestAuthorGroupMatchesRepoCaseInsensitively(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	if err := s.SetAuthorGroup(ctx, Author{Repo: "Org/Repo-A", GitHubHandle: "alice", Group: "core"}); err != nil {
		t.Fatal(err)
	}

	// The repo as discovery would spell it, from config.
	got, err := s.AuthorGroup(ctx, "org/repo-a", "alice")
	if err != nil {
		t.Fatal(err)
	}
	if got.Group != "core" {
		t.Errorf("AuthorGroup with differently-cased repo = %+v, want the core row", got)
	}

	// The listing filter and the delete must agree with the lookup, or the
	// roster can be seen but not managed.
	authors, err := s.ListAuthors(ctx, "org/repo-a", "")
	if err != nil {
		t.Fatal(err)
	}
	if len(authors) != 1 {
		t.Errorf("ListAuthors with differently-cased repo = %+v, want the one row", authors)
	}
	if err := s.RemoveAuthor(ctx, "ORG/REPO-A", "alice"); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.AuthorGroup(ctx, "Org/Repo-A", "alice"); got.Group != "" {
		t.Errorf("RemoveAuthor with differently-cased repo left the row: %+v", got)
	}
}

// The wildcard row must not be reachable by a repo literally named "*" in a
// different case, and an exact repo row must still beat the wildcard when
// only their case differs from the query.
func TestAuthorGroupRepoPrecedenceSurvivesCaseFolding(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	for _, a := range []Author{
		{Repo: WildcardRepo, GitHubHandle: "bob", Group: "outsider"},
		{Repo: "Org/Repo-A", GitHubHandle: "bob", Group: "core"},
	} {
		if err := s.SetAuthorGroup(ctx, a); err != nil {
			t.Fatal(err)
		}
	}
	got, err := s.AuthorGroup(ctx, "org/repo-a", "BOB")
	if err != nil {
		t.Fatal(err)
	}
	if got.Group != "core" {
		t.Errorf("exact repo row must win over the wildcard even when case differs, got %+v", got)
	}
}

// TestTailscaleLoginIdentity pins the column that decides who may steer whose
// review. It is the roster's only authorisation-bearing field, so the
// properties that matter are: it resolves back to a GitHub handle, matching
// ignores case (the header carries the identity provider's casing and the
// roster whatever the operator typed), unset rows never match, and two people
// cannot claim the same login.
func TestTailscaleLoginIdentity(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	must := func(a Author) {
		t.Helper()
		if err := s.SetAuthorGroup(ctx, a); err != nil {
			t.Fatal(err)
		}
	}
	must(Author{Repo: "*", GitHubHandle: "ada", Group: "approver", TailscaleLogin: "Ada@Example.com"})
	must(Author{Repo: "*", GitHubHandle: "grace", Group: "approver", Email: "grace@example.com"})

	t.Run("resolves to the handle, case-insensitively", func(t *testing.T) {
		for _, probe := range []string{"Ada@Example.com", "ada@example.com", "ADA@EXAMPLE.COM"} {
			got, ok, err := s.AuthorByTailscaleLogin(ctx, probe)
			if err != nil || !ok {
				t.Fatalf("%s: ok=%v err=%v", probe, ok, err)
			}
			if got.GitHubHandle != "ada" {
				t.Errorf("%s resolved to %q, want ada", probe, got.GitHubHandle)
			}
		}
	})

	t.Run("a row with no login never matches", func(t *testing.T) {
		// grace has an email but no tailscale login. Email must not stand in
		// for it: that is the whole reason the column is separate.
		if _, ok, err := s.AuthorByTailscaleLogin(ctx, "grace@example.com"); err != nil || ok {
			t.Errorf("an email must not resolve as a tailscale login, got ok=%v err=%v", ok, err)
		}
		if _, ok, err := s.AuthorByTailscaleLogin(ctx, ""); err != nil || ok {
			t.Errorf("an empty header must resolve to nobody, got ok=%v err=%v", ok, err)
		}
	})

	t.Run("several rows may leave it unset", func(t *testing.T) {
		// The unique index must not make "no login" a scarce resource: most of
		// the roster will never have one.
		must(Author{Repo: "o/r", GitHubHandle: "alice", Group: "approver"})
		must(Author{Repo: "o/r", GitHubHandle: "bob", Group: "approver"})
		if _, ok, _ := s.AuthorByTailscaleLogin(ctx, "nobody@example.com"); ok {
			t.Error("an unknown login must resolve to nobody")
		}
	})

	t.Run("two people cannot claim one login", func(t *testing.T) {
		err := s.SetAuthorGroup(ctx, Author{
			Repo: "*", GitHubHandle: "impostor", Group: "approver",
			TailscaleLogin: "ada@example.com",
		})
		if err == nil {
			t.Fatal("a second row claiming the same login must be refused: it would let one person steer as another")
		}
	})

	t.Run("the owner may still update their own row", func(t *testing.T) {
		must(Author{Repo: "*", GitHubHandle: "ada", Group: "commenter", TailscaleLogin: "ada@example.com"})
		got, ok, err := s.AuthorByTailscaleLogin(ctx, "ada@example.com")
		if err != nil || !ok || got.Group != "commenter" {
			t.Fatalf("re-setting the same person must work, got %+v ok=%v err=%v", got, ok, err)
		}
	})
}
