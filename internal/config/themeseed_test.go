package config

import (
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestThemeSeedIsMadeOnceAndKept(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state", "theme-seed")
	first, err := ThemeSeed(path)
	if err != nil {
		t.Fatal(err)
	}
	for range 3 {
		if again, err := ThemeSeed(path); err != nil || again != first {
			t.Fatalf("seed = %d, %v; want %d again", again, err, first)
		}
	}
	entries, err := os.ReadDir(filepath.Dir(path))
	if err != nil || len(entries) != 1 {
		t.Errorf("state dir holds %v (%v), want the seed alone", entries, err)
	}
}

func TestThemeSeedAgreesWhenDaemonsStartTogether(t *testing.T) {
	path := filepath.Join(t.TempDir(), "theme-seed")
	seeds := make([]uint32, 16)
	var wg sync.WaitGroup
	for i := range seeds {
		wg.Go(func() {
			seed, err := ThemeSeed(path)
			if err != nil {
				t.Error(err)
			}
			seeds[i] = seed
		})
	}
	wg.Wait()
	for _, seed := range seeds {
		if seed != seeds[0] {
			t.Fatalf("seeds differ: %v", seeds)
		}
	}
}

// A seed that cannot be read is reported and left alone: it may be a file
// somebody else put there.
func TestThemeSeedLeavesAnUnreadableFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "theme-seed")
	if err := os.WriteFile(path, []byte("not a number"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := ThemeSeed(path); err == nil {
		t.Error("want an error naming the file")
	}
	if raw, _ := os.ReadFile(path); string(raw) != "not a number" {
		t.Errorf("file became %q", raw)
	}
}

func TestThemeSeedIsUsableWhenItCannotBeSaved(t *testing.T) {
	blocked := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(blocked, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := saveThemeSeed(filepath.Join(blocked, "theme-seed"), 7); err == nil {
		t.Fatal("saving under a file should fail")
	}
	if _, err := ThemeSeed(filepath.Join(blocked, "theme-seed")); err == nil {
		t.Fatal("want the failure reported alongside the seed")
	}
}
