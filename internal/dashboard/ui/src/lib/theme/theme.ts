import { writable } from 'svelte/store';
import { easterOf } from './year/easter';

// The seasonal decoration set. The daemon decides which one is active (it owns
// the calendar rule for `auto`); the page only draws it.

export const THEMES = [
  'none', 'halloween', 'bonfire', 'christmas', 'aurora',
  'valentine', 'hares', 'easter', 'bluebells', 'fete', 'wimbledon', 'seaside', 'harvest',
] as const;
export type ThemeName = (typeof THEMES)[number];

const known = (name: string | null): ThemeName | undefined => THEMES.find((t) => t === name);

// Every set is one scene that changes with the day, so each name also stands
// for a day: what it shows when chosen by name. Easter's is Easter Sunday.
const PINS: Partial<Record<ThemeName, string>> = {
  christmas: '12-20', aurora: '01-18', valentine: '02-12', hares: '03-14', bluebells: '05-10', fete: '06-14',
  wimbledon: '07-08', seaside: '08-10', harvest: '09-16', halloween: '10-29', bonfire: '11-05',
};
const pinOf = (theme: ThemeName, easter: string) => (theme === 'easter' ? easter : PINS[theme]);
// The set each month's days belong to, as the daemon's calendar has it.
const BY_MONTH: Record<string, ThemeName> = {
  '12': 'christmas', '01': 'aurora', '02': 'valentine', '03': 'hares', '04': 'easter', '05': 'bluebells',
  '06': 'fete', '07': 'wimbledon', '08': 'seaside', '09': 'harvest', '10': 'halloween', '11': 'bonfire',
};

// What a scene is drawn from: the set, the day of the year ("12-22", empty
// with none), the installation's seed, and when Easter is this year.
export type Season = { theme: ThemeName; day: string; seed: number; easter: string };
export const season = writable<Season>({ theme: 'none', day: '', seed: 0, easter: '' });

// `?theme=<name>` previews a set whatever the config or the date says. Read
// once at load: in-app navigation drops the query string.
const query = new URLSearchParams(location.search);
const preview = known(query.get('theme'));
// `?theme-day=02-03` previews any day of the year, and
// `?theme-seed=7` somebody else's place.
const isDay = (day: string | null): day is string => /^\d\d-\d\d$/.test(day ?? '');
const dayAsked = query.get('theme-day');
const previewDay = isDay(dayAsked) ? dayAsked : null;
const seedAsked = query.get('theme-seed');
const previewSeed = seedAsked !== null && /^\d+$/.test(seedAsked) ? Number(seedAsked) : null;

// Marks the active set on <html>. No set, no mark.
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
export const setOf = (day: string | null): ThemeName | undefined => (day ? BY_MONTH[day.slice(0, 2)] : undefined);

// The scene to draw for what the daemon sent. A day asked for wins; then a
// set asked for shows its own pinned day; then the daemon's calendar day;
// and a set the config names, which comes with no day, its pin.
export function resolveSeason(sent: { theme: string; theme_day?: string; theme_seed?: number }): Season {
  const easter = easterOf(new Date().getFullYear());
  const theme = preview ?? setOf(previewDay) ?? resolveTheme(sent.theme);
  const pin = pinOf(theme, easter);
  const day = previewDay ?? (preview ? pin : sent.theme_day || pin);
  return { theme, day: pin ? day ?? '' : '', seed: previewSeed ?? sent.theme_seed ?? 0, easter };
}
