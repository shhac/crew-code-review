package dashboard

import (
	"net/http"
	"testing"

	"github.com/shhac/crew-code-review/internal/config"
)

// The page draws whatever set the daemon names, so the response must carry
// the resolved set, not the setting: an unknown value arrives as none rather
// than as a name the page has to second-guess.
func TestHandleConfigNamesTheResolvedTheme(t *testing.T) {
	for configured, want := range map[string]string{
		config.ThemeHalloween: config.ThemeHalloween,
		config.ThemeBonfire:   config.ThemeBonfire,
		config.ThemeChristmas: config.ThemeChristmas,
		config.ThemeAurora:    config.ThemeAurora,
		config.ThemeValentine: config.ThemeValentine,
		config.ThemeHares:     config.ThemeHares,
		config.ThemeEaster:    config.ThemeEaster,
		config.ThemeBluebells: config.ThemeBluebells,
		config.ThemeFete:      config.ThemeFete,
		config.ThemeSeaside:   config.ThemeSeaside,
		config.ThemeWimbledon: config.ThemeWimbledon,
		config.ThemeHarvest:   config.ThemeHarvest,
		config.ThemeNone:      config.ThemeNone,
		"xmas":                config.ThemeNone,
	} {
		s := newTestServer(&fakeStore{}, config.Config{Dashboard: config.DashboardSettings{Theme: configured}})
		code, resp := doJSON(t, s.handleConfig, http.MethodGet, "/api/config", "")
		if code != http.StatusOK || resp["theme"] != want {
			t.Errorf("theme %q: code %d, theme = %v, want %q", configured, code, resp["theme"], want)
		}
	}
}

func TestHandleConfigSendsTheDayAndSeed(t *testing.T) {
	for configured, dated := range map[string]bool{"": true, config.ThemeAuto: true, config.ThemeAurora: false, config.ThemeNone: false} {
		s := newTestServer(&fakeStore{}, config.Config{Dashboard: config.DashboardSettings{Theme: configured}})
		s.themeSeed = 4294967295
		_, resp := doJSON(t, s.handleConfig, http.MethodGet, "/api/config", "")
		day, _ := resp["theme_day"].(string)
		if (len(day) == len("12-22")) != dated {
			t.Errorf("theme %q: day %q, want one: %v", configured, day, dated)
		}
		if resp["theme_seed"] != float64(4294967295) {
			t.Errorf("theme %q: seed %v", configured, resp["theme_seed"])
		}
	}
}
