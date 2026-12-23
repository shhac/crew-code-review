package config

import (
	"fmt"
	"slices"
	"strings"
	"time"
)

// Dashboard themes are the names of the decoration the web UI layers over its
// pages: one scene that changes with the day of the year, each name standing
// for a day it can be held on (the UI's theme.ts says which). Cosmetic only:
// nothing about the queue or a review reads them.
const (
	ThemeAuto      = "auto" // the default: follows the calendar
	ThemeNone      = "none"
	ThemeHalloween = "halloween"
	ThemeBonfire   = "bonfire"
	ThemeChristmas = "christmas"
	ThemeAurora    = "aurora"
	ThemeValentine = "valentine"
	ThemeHares     = "hares"
	ThemeEaster    = "easter"
	ThemeBluebells = "bluebells"
	ThemeFete      = "fete"
	ThemeSeaside   = "seaside"
	ThemeWimbledon = "wimbledon"
	ThemeHarvest   = "harvest"
)

// Themes are the valid values of dashboard.theme.
var Themes = []string{ThemeAuto, ThemeNone, ThemeHalloween, ThemeBonfire, ThemeChristmas, ThemeAurora, ThemeValentine, ThemeHares, ThemeEaster, ThemeBluebells, ThemeFete, ThemeWimbledon, ThemeSeaside, ThemeHarvest}

// seasonalThemes is the name auto goes by, by month. The page draws from
// DashboardThemeDay when it has one, so this only names the season.
var seasonalThemes = map[time.Month]string{
	time.January:   ThemeAurora,
	time.February:  ThemeValentine,
	time.March:     ThemeHares,
	time.April:     ThemeEaster,
	time.May:       ThemeBluebells,
	time.June:      ThemeFete,
	time.July:      ThemeWimbledon,
	time.August:    ThemeSeaside,
	time.September: ThemeHarvest,
	time.October:   ThemeHalloween,
	time.November:  ThemeBonfire,
	time.December:  ThemeChristmas,
}

// ValidTheme reports whether s names a dashboard theme.
func ValidTheme(s string) bool { return slices.Contains(Themes, s) }

// DashboardThemeDay is the day of the year the theme should show at now, as
// "12-22". Empty unless it follows the calendar: a set chosen by name looks
// the same whenever it is looked at.
func (c Config) DashboardThemeDay(now time.Time) string {
	if c.Dashboard.Theme != "" && c.Dashboard.Theme != ThemeAuto {
		return ""
	}
	return now.Format("01-02")
}

// DashboardTheme is the decoration set to show at now: auto resolved against
// the calendar, a named set as named.
//
// An unrecognised value shows nothing. Scoring reads a typo as its most
// useful mode because silently losing points is the failure nobody notices;
// a misspelt theme costs a missing pumpkin, which is not worth guessing for.
// ValidateDashboard reports it through doctor instead.
func (c Config) DashboardTheme(now time.Time) string {
	theme := c.Dashboard.Theme
	if theme == "" || theme == ThemeAuto {
		if seasonal, ok := seasonalThemes[now.Month()]; ok {
			return seasonal
		}
		return ThemeNone
	}
	if !ValidTheme(theme) {
		return ThemeNone
	}
	return theme
}

// ValidateDashboard reports dashboard settings that will not be read as
// written. `config set` refuses these already; this catches a hand edit.
func (c Config) ValidateDashboard() []string {
	if c.Dashboard.Theme == "" || ValidTheme(c.Dashboard.Theme) {
		return nil
	}
	return []string{fmt.Sprintf("dashboard.theme is %q; valid: %s (showing %q meanwhile)",
		c.Dashboard.Theme, strings.Join(Themes, ", "), ThemeNone)}
}
