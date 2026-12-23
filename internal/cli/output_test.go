package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	libcli "github.com/shhac/lib-agent-cli/cli"
)

// captureStdout routes records into a buffer under the given -f format.
func captureStdout(t *testing.T, format string) *bytes.Buffer {
	t.Helper()
	var buf bytes.Buffer
	oldOut, oldGlobals := stdout, globals
	stdout, globals = &buf, &libcli.Globals{Format: format}
	t.Cleanup(func() { stdout, globals = oldOut, oldGlobals })
	return &buf
}

type listed struct {
	HeadSHA string `json:"head_sha"`
}

// -f json has to be ONE document. Emitting each record on its own printed N
// pretty objects back to back, which no JSON parser reads as a whole.
func TestListUnderJSONIsOneDocument(t *testing.T) {
	buf := captureStdout(t, "json")
	if err := emitEach([]listed{{"a"}, {"b"}}, nil); err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Data []listed `json:"data"`
	}
	if err := json.Unmarshal(buf.Bytes(), &doc); err != nil {
		t.Fatalf("-f json list is not one JSON document (%v):\n%s", err, buf)
	}
	if len(doc.Data) != 2 || doc.Data[0].HeadSHA != "a" || doc.Data[1].HeadSHA != "b" {
		t.Errorf("data = %+v, want both records in order", doc.Data)
	}
}

func TestEmptyListUnderJSONIsAnEmptyArray(t *testing.T) {
	buf := captureStdout(t, "json")
	if err := emitEach([]listed{}, nil); err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(buf.Bytes(), &doc); err != nil {
		t.Fatal(err)
	}
	if data, ok := doc["data"].([]any); !ok || len(data) != 0 {
		t.Errorf("data = %#v, want an empty array, not null", doc["data"])
	}
}

// yaml marshals Go structs by FIELD name, so each record still has to pass
// through JSON first to keep the tag names every other format uses.
func TestListUnderYAMLIsOneDocumentWithJSONKeys(t *testing.T) {
	buf := captureStdout(t, "yaml")
	if err := emitEach([]listed{{"a"}, {"b"}}, nil); err != nil {
		t.Fatal(err)
	}
	out := buf.String()
	if !strings.HasPrefix(out, "data:") || strings.Count(out, "data:") != 1 {
		t.Errorf("-f yaml list is not one data envelope:\n%s", out)
	}
	if strings.Count(out, "head_sha:") != 2 || strings.Contains(out, "HeadSHA") {
		t.Errorf("records lost their json key names:\n%s", out)
	}
}

// The default format is the one scripts read, so moving to the list writer
// must not change a byte of it.
func TestListUnderNDJSONMatchesOneRecordPerLine(t *testing.T) {
	items := []listed{{"a"}, {"b"}}
	buf := captureStdout(t, "")
	if err := emitEach(items, nil); err != nil {
		t.Fatal(err)
	}
	listedOut := buf.String()
	buf.Reset()
	for _, it := range items {
		if err := emit(it); err != nil {
			t.Fatal(err)
		}
	}
	if listedOut != buf.String() {
		t.Errorf("NDJSON changed:\n got %q\nwant %q", listedOut, buf.String())
	}
}
