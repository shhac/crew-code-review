import { writable } from 'svelte/store';

// The seasonal decoration set. The daemon decides which one is active (it owns
// the calendar rule for `auto`); the page only draws it.

export const THEMES = [
  'none', 'halloween', 'bonfire', 'christmas', 'aurora',
  'valentine', 'hares', 'easter', 'bluebells', 'fete', 'wimbledon', 'seaside', 'harvest',
] as const;
export type ThemeName = (typeof THEMES)[number];

const known = (name: string | null): ThemeName | undefined => THEMES.find((t) => t === name);

// Winter's three names are one scene that changes with the day, so each of
// them also stands for a day: what it shows when chosen by name.
const PINS: Partial<Record<ThemeName, string>> = { christmas: '12-20', aurora: '01-18', valentine: '02-12' };
const WINTER: Record<string, ThemeName> = { '12': 'christmas', '01': 'aurora', '02': 'valentine' };

// What a scene is drawn from: the set, the day of the year ("12-22", empty
// for a set that does not change by day), and the installation's seed.
export type Season = { theme: ThemeName; day: string; seed: number };
export const season = writable<Season>({ theme: 'none', day: '', seed: 0 });

// `?theme=<name>` previews a set whatever the config or the date says. Read
// once at load: in-app navigation drops the query string.
const query = new URLSearchParams(location.search);
const preview = known(query.get('theme'));
// `?theme-day=02-03` previews winter on any of its days, and
// `?theme-seed=7` somebody else's place.
const isDay = (day: string | null): day is string => /^\d\d-\d\d$/.test(day ?? '');
const dayAsked = query.get('theme-day');
const previewDay = isDay(dayAsked) ? dayAsked : null;
const seedAsked = query.get('theme-seed');
const previewSeed = seedAsked !== null && /^\d+$/.test(seedAsked) ? Number(seedAsked) : null;

// Marks the active set on <html>, where styles/themes.css picks up its
// palette. No set, no mark: the dashboard's own colours apply.
export function markTheme(name: ThemeName, root: HTMLElement = document.documentElement) {
  if (name === 'none') {
    delete root.dataset.theme;
    return;
  }
  root.dataset.theme = name;
}

export function resolveTheme(active: string): ThemeName {
  return preview ?? known(active) ?? 'none';
}

// The set a day belongs to, for whoever gives only a day.
export const setOf = (day: string | null): ThemeName | undefined => (day ? WINTER[day.slice(0, 2)] : undefined);

// The scene to draw for what the daemon sent. A day asked for wins; then a
// set asked for shows its own pinned day; then the daemon's calendar day;
// and a set the config names, which comes with no day, its pin.
export function resolveSeason(sent: { theme: string; theme_day?: string; theme_seed?: number }): Season {
  const theme = preview ?? setOf(previewDay) ?? resolveTheme(sent.theme);
  const pin = PINS[theme];
  const day = previewDay ?? (preview ? pin : sent.theme_day || pin);
  return { theme, day: pin ? day ?? '' : '', seed: previewSeed ?? sent.theme_seed ?? 0 };
}
