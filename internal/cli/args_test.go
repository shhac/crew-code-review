package cli

import "testing"

func TestParseRepoNumber(t *testing.T) {
	cases := []struct {
		name    string
		args    []string
		repo    string
		number  int
		wantErr bool
	}{
		{"valid", []string{"o/r", "7"}, "o/r", 7, false},
		{"bad repo", []string{"not-a-repo", "7"}, "", 0, true},
		{"non integer", []string{"o/r", "wat"}, "", 0, true},
		{"zero", []string{"o/r", "0"}, "", 0, true},
		{"negative", []string{"o/r", "-1"}, "", 0, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			repo, number, err := parseRepoNumber(tc.args)
			if tc.wantErr {
				if err == nil {
					t.Fatal("expected an error")
				}
				return
			}
			if err != nil || repo != tc.repo || number != tc.number {
				t.Fatalf("parseRepoNumber = %q, %d, %v; want %q, %d, nil", repo, number, err, tc.repo, tc.number)
			}
		})
	}
}

func TestRemoveFold(t *testing.T) {
	got, removed := filterFold([]string{"a/b", "C/D", "e/f"}, self, "c/d")
	if removed != 1 {
		t.Errorf("removed = %d, want 1", removed)
	}
	if len(got) != 2 || got[0] != "a/b" || got[1] != "e/f" {
		t.Errorf("case-insensitive removal failed: %v", got)
	}
	if got, _ := filterFold([]string{"a/b"}, self, "x/y"); len(got) != 1 {
		t.Errorf("no-match must keep the list: %v", got)
	}
	if got, _ := filterFold(nil, self, "a/b"); len(got) != 0 {
		t.Errorf("nil list: %v", got)
	}
}
