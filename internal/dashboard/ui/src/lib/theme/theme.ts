import { writable } from 'svelte/store';
import { easterOf } from './year/easter';

// The names a season can be asked for by. The daemon decides which one is
// active (it owns the calendar rule for `auto`); the page only draws it.

export const THEMES = [
  'none', 'halloween', 'bonfire', 'christmas', 'aurora',
  'valentine', 'hares', 'easter', 'bluebells', 'fete', 'wimbledon', 'seaside', 'harvest',
] as const;
export type ThemeName = (typeof THEMES)[number];

const known = (name: string | null): ThemeName | undefined => THEMES.find((t) => t === name);

// It is all one scene that changes with the day, so a name only stands for a
// day of the year. Easter's is Easter Sunday, whenever that is.
type Pinned = Exclude<ThemeName, 'none' | 'easter'>;
const PINS: Record<Pinned, string> = {
  christmas: '12-20', aurora: '01-18', valentine: '02-12', hares: '03-14', bluebells: '05-10', fete: '06-14',
  wimbledon: '07-08', seaside: '08-10', harvest: '09-16', halloween: '10-29', bonfire: '11-05',
};
export function pinOf(theme: ThemeName, easter = easterThisYear()): string {
  if (theme === 'none') return '';
  return theme === 'easter' ? easter : PINS[theme];
}
const easterThisYear = () => easterOf(new Date().getFullYear());

// What the scene is drawn from: the day of the year ("12-22", or empty for
// no scene at all), the installation's seed, and when Easter is this year.
export type Season = { day: string; seed: number; easter: string };
export const season = writable<Season>({ day: '', seed: 0, easter: '' });

// `?theme=<name>` previews a set whatever the config or the date says. Read
// once at load: in-app navigation drops the query string.
const query = new URLSearchParams(location.search);
export const preview = known(query.get('theme'));
// `?theme-day=02-03` previews any day of the year, and
// `?theme-seed=7` somebody else's place.
const isDay = (day: string | null): day is string => /^\d\d-\d\d$/.test(day ?? '');
const dayAsked = query.get('theme-day');
const previewDay = isDay(dayAsked) ? dayAsked : null;
const seedAsked = query.get('theme-seed');
const previewSeed = seedAsked !== null && /^\d+$/.test(seedAsked) ? Number(seedAsked) : null;

type Sent = { theme: string; theme_day?: string; theme_seed?: number };

// Asked for no scene, there is none. Then a day asked for wins; then a set
// asked for shows its own pinned day; then the daemon's calendar day; and a
// set the config names, which comes with no day, its pin.
function dayOf(sent: Sent, easter: string): string {
  if (preview === 'none') return '';
  if (previewDay) return previewDay;
  if (preview) return pinOf(preview, easter);
  const theme = known(sent.theme) ?? 'none';
  return theme === 'none' ? '' : sent.theme_day || pinOf(theme, easter);
}

export function resolveSeason(sent: Sent): Season {
  const easter = easterThisYear();
  return { day: dayOf(sent, easter), seed: previewSeed ?? sent.theme_seed ?? 0, easter };
}
