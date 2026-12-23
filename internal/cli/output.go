package cli

import (
	"encoding/json"
	"io"
	"os"

	libcli "github.com/shhac/lib-agent-cli/cli"
	output "github.com/shhac/lib-agent-output"
)

// globals is the live flag snapshot, set once by newRootCmd so emit can honor
// -f/--format. Color is wired process-wide by libcli.NewRoot (--color →
// output.SetColorMode), so routing through EmitItem picks it up too.
var globals *libcli.Globals

// stdout is where records go; a variable so tests can read what a command
// printed.
var stdout io.Writer = os.Stdout

func format() string {
	if globals == nil {
		return ""
	}
	return globals.Format
}

// emit writes one record to stdout through the family output contract:
// NDJSON by default, -f json|yaml as the bare object, --color-aware.
func emit(v any) error {
	v, err := yamlReady(output.Format(format()), v)
	if err != nil {
		return err
	}
	return libcli.EmitItem(stdout, format(), v)
}

// emitList writes a list through the family list contract: NDJSON is one
// record per line, then one line per @-prefixed meta key; -f json|yaml is ONE
// document, {"data": [...], <meta keys>}. Emitting each item as a record of
// its own printed N concatenated documents under -f json, which no JSON
// parser reads as one, and N unseparated mappings under yaml. record maps an
// item (with its index) to the emitted shape; nil emits items as-is.
func emitList[T any](items []T, record func(int, T) any, meta map[string]any) error {
	f, err := output.ResolveFormat(format(), output.FormatNDJSON)
	if err != nil {
		return err
	}
	// Never nil, so an empty list still renders as "data": [] rather than null.
	records := make([]any, 0, len(items))
	for i, item := range items {
		v := any(item)
		if record != nil {
			v = record(i, item)
		}
		if v, err = yamlReady(f, v); err != nil {
			return err
		}
		records = append(records, v)
	}
	trailer := make(map[string]any, len(meta))
	for k, v := range meta {
		if trailer[k], err = yamlReady(f, v); err != nil {
			return err
		}
	}
	return output.WriteList(stdout, f, records, trailer, nil)
}

// summaryKey carries a command's closing summary as list metadata rather
// than as one more record. As a bare trailing record it was indistinguishable
// from an item to anything reading records, and under -f json it could not
// sit in the data array without mixing two shapes there.
const summaryKey = "@summary"

// listStream is emitList for a list produced one item at a time. NDJSON
// writes each record as it arrives, so a slow sweep shows its progress; a
// json or yaml document cannot be written until the list is complete, so
// those formats buffer and write the one document at close.
type listStream struct {
	f       output.Format
	pending []any
}

func newListStream() (*listStream, error) {
	f, err := output.ResolveFormat(format(), output.FormatNDJSON)
	if err != nil {
		return nil, err
	}
	return &listStream{f: f}, nil
}

func (l *listStream) add(v any) error {
	if l.f == output.FormatNDJSON {
		return emit(v)
	}
	l.pending = append(l.pending, v)
	return nil
}

// close writes the metadata: the trailing lines under NDJSON, the whole
// {"data": [...], <meta>} document otherwise.
func (l *listStream) close(meta map[string]any) error {
	return emitList(l.pending, nil, meta)
}

// yamlReady JSON-round-trips a value bound for the yaml encoder, so it uses
// the json-tag key names (yaml.v3 marshals Go structs by field name
// otherwise). The NDJSON/json paths marshal with the tags anyway and skip
// the extra encode.
func yamlReady(f output.Format, v any) (any, error) {
	if f != output.FormatYAML {
		return v, nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	var normalized any
	if err := json.Unmarshal(b, &normalized); err != nil {
		return nil, err
	}
	return normalized, nil
}

// emitEach is emitList with no metadata: the shared frame behind every
// ls-style command.
func emitEach[T any](items []T, record func(int, T) any) error {
	return emitList(items, record, nil)
}
