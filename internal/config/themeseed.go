package config

import (
	"errors"
	"fmt"
	"io/fs"
	"math/rand/v2"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/shhac/lib-agent-cli/xdg"
)

// ThemeSeedPath is where this installation's theme seed is kept: the number
// that decides where the dashboard's seasonal scene puts things, so each
// daemon's page is a place of its own and stays that way. State: losing it
// only moves the scenery.
func ThemeSeedPath() string {
	return filepath.Join(xdg.StateDir(appID), "theme-seed")
}

// ThemeSeed reads the seed at path, making and saving one the first time. It
// is random rather than derived from the hostname, because it is sent to
// everyone who can open the page.
//
// The seed is usable even with an error: it is then good for this process
// only, and the caller may say so.
func ThemeSeed(path string) (uint32, error) {
	seed, err := readThemeSeed(path)
	if err == nil {
		return seed, nil
	}
	fresh := rand.Uint32()
	if !errors.Is(err, fs.ErrNotExist) {
		return fresh, err
	}
	if err := saveThemeSeed(path, fresh); err != nil {
		// Two daemons starting together both make one; the first to land wins.
		if errors.Is(err, fs.ErrExist) {
			if seed, err := readThemeSeed(path); err == nil {
				return seed, nil
			}
		}
		return fresh, err
	}
	return fresh, nil
}

func readThemeSeed(path string) (uint32, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	n, err := strconv.ParseUint(strings.TrimSpace(string(raw)), 10, 32)
	if err != nil {
		return 0, fmt.Errorf("theme seed %s: %w", path, err)
	}
	return uint32(n), nil
}

// saveThemeSeed writes a whole file and only then gives it its name, which
// fails when the name is taken, so nobody reads half a seed or replaces one.
func saveThemeSeed(path string, seed uint32) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), "theme-seed-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(tmp.Name()) }()
	_, err = fmt.Fprintln(tmp, seed)
	if err := errors.Join(err, tmp.Close()); err != nil {
		return err
	}
	return os.Link(tmp.Name(), path)
}
