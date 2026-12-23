package cli

import (
	"fmt"
	"os"
	"time"

	output "github.com/shhac/lib-agent-output"
)

// logLine is one daemon log record. The timestamp is the point: a log full of
// "skipping repo this cycle" cannot answer when it started, how often it
// repeats, or whether it ever stopped, and that is exactly the question a
// stalled sweep raises. Level is the other: the lines worth grepping for are
// the ones where discovery gave up on a repo.
//
// msg stays a formatted sentence rather than named fields. Every call site is
// Printf-shaped today; giving the ones that earn it real fields is a later
// change this shape leaves room for.
type logLine struct {
	TS    string `json:"ts"`
	Level string `json:"level"`
	Msg   string `json:"msg"`
}

// stderrLog writes the daemon's log to stderr as NDJSON, so stdout stays clean
// for any records a command emits and the daemon's own output obeys the same
// family contract (and colouring) as everything else.
var stderrLog = output.NewNDJSONWriter(os.Stderr)

func stderrLogAt(level, format string, args ...any) {
	_ = stderrLog.WriteItem(logLine{
		TS:    time.Now().UTC().Format(time.RFC3339),
		Level: level,
		Msg:   fmt.Sprintf(format, args...),
	})
}

// stderrLogf is the daemon/run log sink.
func stderrLogf(format string, args ...any) { stderrLogAt("info", format, args...) }

// stderrWarnf is its severity-carrying sibling, for the things somebody
// reading a log is actually looking for.
func stderrWarnf(format string, args ...any) { stderrLogAt("warn", format, args...) }

// logSinks is the severity-tagged log pair the scheduler and discoverer write
// through. One value rather than two parameters because the two are always
// chosen together: a one-shot run sends both straight to stderr, while the
// daemon tees both into the dashboard's ring, and splitting them has already
// meant every warning in the daemon arriving as an info line that happened to
// start with the word "warning".
type logSinks struct {
	infof func(string, ...any)
	warnf func(string, ...any)
}
