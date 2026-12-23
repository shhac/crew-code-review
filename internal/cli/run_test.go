package cli

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/shhac/crew-code-review/internal/config"
	"github.com/shhac/crew-code-review/internal/store"
)

// TestRunSummary pins the trailing record `run` prints after the outcome rows.
// It was extracted specifically so the stdout shape could be tested without a
// store or a scheduler, and then never was — while being the contract a cron
// entry or a wrapping script actually reads.
func TestRunSummary(t *testing.T) {
	t.Run("buckets outcomes by verdict", func(t *testing.T) {
		got := runSummary([]store.Review{
			{Verdict: "APPROVED"},
			{Verdict: "COMMENTED"},
			{Verdict: "COMMENTED"},
			{Verdict: "ERROR"},
		}, 90*time.Second)

		if got["outcomes"] != 4 {
			t.Errorf("outcomes = %v, want 4", got["outcomes"])
		}
		if got["duration_secs"] != 90 {
			t.Errorf("duration_secs = %v, want 90", got["duration_secs"])
		}
		by, ok := got["by_verdict"].(map[string]int)
		if !ok {
			t.Fatalf("by_verdict = %T, want map[string]int", got["by_verdict"])
		}
		if by["COMMENTED"] != 2 || by["APPROVED"] != 1 || by["ERROR"] != 1 {
			t.Errorf("by_verdict = %v", by)
		}
	})

	// An empty run still has to emit a well-formed record: a nil map marshals
	// to JSON null, which a consumer indexing into it would choke on.
	t.Run("an idle run emits an empty object, not null", func(t *testing.T) {
		got := runSummary(nil, time.Second)
		if got["outcomes"] != 0 {
			t.Errorf("outcomes = %v, want 0", got["outcomes"])
		}
		b, err := json.Marshal(got)
		if err != nil {
			t.Fatal(err)
		}
		var back map[string]any
		if err := json.Unmarshal(b, &back); err != nil {
			t.Fatal(err)
		}
		if back["by_verdict"] == nil {
			t.Errorf("by_verdict marshalled to null, want an empty object: %s", b)
		}
	})
}

// TestRunUsageFnPolarity pins the money gate's direction. nil means "skip the
// floor check", and scheduler.New fills a nil Usage with a fail-open stub, so
// an inverted condition here would drain the queue against an account the
// daemon had deliberately parked — with no error anywhere. usage/lazy_test.go
// opens by calling this the money path and records that `run` used to skip the
// floor entirely; it tests the Cache half, and nothing tested this half.
func TestRunUsageFnPolarity(t *testing.T) {
	cfg := config.Config{}

	if fn := runUsageFn(context.Background(), cfg, false); fn == nil {
		t.Error("without --ignore-usage-floor the floor must be checked, and nil means it is not")
	}
	if fn := runUsageFn(context.Background(), cfg, true); fn != nil {
		t.Error("--ignore-usage-floor asks for exactly one thing, and this is it")
	}
}

// The summary is metadata about the run, not one more outcome: a bare record
// looked like a malformed outcome to anything reading records.
func TestRunSummaryRidesAsMetadata(t *testing.T) {
	outcomes := []store.Review{{Repo: "o/r", Number: 1, Verdict: store.VerdictApproved}}

	t.Run("ndjson", func(t *testing.T) {
		buf := captureStdout(t, "")
		if err := emitRun(outcomes, time.Minute); err != nil {
			t.Fatal(err)
		}
		lines := strings.Split(strings.TrimSpace(buf.String()), "\n")
		if len(lines) != 2 {
			t.Fatalf("want one outcome line and one @summary line, got:\n%s", buf)
		}
		var trailer map[string]map[string]any
		if err := json.Unmarshal([]byte(lines[1]), &trailer); err != nil {
			t.Fatal(err)
		}
		if got := trailer["@summary"]["outcomes"]; got != float64(1) {
			t.Errorf("@summary line = %s, want outcomes 1", lines[1])
		}
	})

	t.Run("json", func(t *testing.T) {
		buf := captureStdout(t, "json")
		if err := emitRun(outcomes, time.Minute); err != nil {
			t.Fatal(err)
		}
		var doc struct {
			Data    []store.Review `json:"data"`
			Summary struct {
				Outcomes     int `json:"outcomes"`
				DurationSecs int `json:"duration_secs"`
			} `json:"@summary"`
		}
		if err := json.Unmarshal(buf.Bytes(), &doc); err != nil {
			t.Fatalf("-f json run output is not one document (%v):\n%s", err, buf)
		}
		if len(doc.Data) != 1 || doc.Summary.Outcomes != 1 || doc.Summary.DurationSecs != 60 {
			t.Errorf("run document = %+v", doc)
		}
	})
}
