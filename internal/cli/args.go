package cli

import (
	"errors"
	"strings"

	output "github.com/shhac/lib-agent-output"

	"github.com/shhac/crew-code-review/internal/config"
	"github.com/shhac/crew-code-review/internal/prref"
)

// filterFold removes every element whose name matches target
// (case-insensitive), returning the kept slice and how many were removed:
// the shared frame behind the case-insensitive rm commands.
func filterFold[T any](list []T, name func(T) string, target string) ([]T, int) {
	kept := list[:0]
	removed := 0
	for _, item := range list {
		if strings.EqualFold(name(item), target) {
			removed++
			continue
		}
		kept = append(kept, item)
	}
	return kept, removed
}

// self is filterFold's name function for plain string lists.
func self(s string) string { return s }

// parseRepoNumber maps the canonical <owner/repo> <number> positional pair
// onto the CLI's error envelope.
func parseRepoNumber(args []string) (string, int, error) {
	ref, err := prref.Parse(args[0], args[1])
	switch {
	case errors.Is(err, prref.ErrRepo):
		return "", 0, invalidRepo(args[0])
	case err != nil:
		return "", 0, output.New("PR number must be an integer, got "+args[1], output.FixableByAgent)
	}
	return ref.Repo, ref.Number, nil
}

// unknownGroup is the shared "no such cohort" error. The resolver deliberately
// treats an unknown group as comment-only rather than failing a review, which
// is right at review time and wrong at write time: here it is a typo someone is
// still looking at, so every command that accepts a group name rejects it the
// same way, listing the same valid set. hint adds the per-command nudge (which
// flag, or where to define one) and may be empty.
func unknownGroup(cfg config.Config, name, hint string) error {
	msg := "Unknown group " + name + ". Valid: " + strings.Join(cfg.GroupNames(), ", ")
	if hint != "" {
		msg += ". " + hint
	}
	return output.New(msg, output.FixableByAgent)
}

// invalidEnum is the shared enum-flag error: one wording for every
// "--flag must be one of ..." failure, built from the same slice the
// completions offer.
func invalidEnum(flag string, valid []string, got string) error {
	return output.New(flag+" must be one of "+strings.Join(valid, ", ")+", got "+got, output.FixableByAgent)
}

// prKey renders the canonical "owner/repo#N" reference used in emit keys and
// error messages.
func prKey(repo string, number int) string {
	return prref.Ref{Repo: repo, Number: number}.String()
}
