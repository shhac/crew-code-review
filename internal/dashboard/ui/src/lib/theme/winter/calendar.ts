import { mixRgb, type Rgb } from '../aurora/aurora';
import { clamp01 } from '../math';

// Winter by the day: 1 December to 29 February, each part of the scene on
// dates of its own, so they overlap and nothing changes together. Everything
// here is a pure function of the day. The year this is a part of, and why it
// runs like this, is in design-docs/decisions/2026-12-the-year-loop.md.

// Days into winter: 1 December is 0.
const MONTHS: Record<string, { start: number; days: number }> = {
  '12': { start: 0, days: 31 },
  '01': { start: 31, days: 31 },
  '02': { start: 62, days: 29 },
};
export const LAST_DAY = 90;

export function dayIndex(date: string): number | null {
  const month = MONTHS[date.slice(0, 2)];
  const day = Number(date.slice(3));
  return month && day >= 1 && day <= month.days ? month.start + day - 1 : null;
}

export function dateOf(index: number): string {
  const [month, { start }] = Object.entries(MONTHS).filter(([, m]) => m.start <= index).sort(([, a], [, b]) => b.start - a.start)[0];
  return `${month}-${String(index - start + 1).padStart(2, '0')}`;
}

// A date in a track below; a wrong one is a mistake in this file.
function on(date: string): number {
  const index = dayIndex(date);
  if (index === null) throw new Error(`${date} is not in winter`);
  return index;
}

// How much there is of something through the winter: its value on the dates
// given, straight lines between, and level before the first and after the
// last.
type Dated<T> = readonly (readonly [date: string, value: T])[];
const track = (points: Dated<number>) => {
  const dated = points.map(([date, value]) => ({ at: on(date), value }));
  return (day: number): number => {
    const next = dated.findIndex((p) => p.at >= day);
    if (next < 0) return dated[dated.length - 1].value;
    if (next === 0) return dated[0].value;
    const a = dated[next - 1], b = dated[next];
    return a.value + ((b.value - a.value) * (day - a.at)) / (b.at - a.at);
  };
};

// What is standing from each date until the next one's.
const stands = <const T>(points: Dated<T>) => {
  const dated = points.map(([date, value]) => ({ at: on(date), value }));
  return (day: number): T => dated.filter((p) => p.at <= day).at(-1)?.value ?? dated[0].value;
};

// 0 none of it to 1 as much as there ever is.
const LEVELS = {
  // On the ledges.
  snow: track([['12-01', 0.25], ['12-12', 0.6], ['12-24', 0.95], ['12-31', 1], ['01-06', 0.65], ['01-14', 0.45], ['01-30', 0.4], ['02-04', 0.2], ['02-09', 0]]),
  frost: track([['12-20', 0], ['01-02', 0.3], ['01-08', 1], ['01-29', 1], ['02-04', 0.25], ['02-08', 0]]),
  icicles: track([['12-04', 0], ['12-15', 0.45], ['12-31', 0.65], ['01-10', 1], ['01-30', 1], ['02-04', 0.55], ['02-10', 0]]),
  drip: track([['01-27', 0], ['02-01', 0.6], ['02-05', 1]]),
  snowdrops: track([['01-27', 0], ['02-03', 0.4], ['02-08', 0.8], ['02-20', 1], ['02-29', 0.7]]),
  crocuses: track([['02-11', 0], ['02-16', 0.4], ['02-23', 1]]),
  grass: track([['02-14', 0], ['02-29', 0.7]]),
  petals: track([['02-05', 0], ['02-09', 0.75], ['02-14', 1], ['02-17', 0.35], ['02-20', 0]]),
  // The machine's own landmark, heaped up and melted away.
  landmark: track([['12-01', 0.45], ['12-12', 1], ['01-30', 1], ['02-05', 0.6], ['02-09', 0]]),
  // In the rail's sky.
  snowfall: track([['12-01', 0.4], ['12-14', 1], ['12-24', 1], ['12-28', 0]]),
  aurora: track([['01-01', 0], ['01-04', 0.35], ['01-09', 1], ['01-28', 1], ['02-02', 0]]),
  stars: track([['12-01', 0.8], ['12-27', 1], ['01-28', 1], ['02-04', 0.5], ['02-29', 0.3]]),
  dawn: track([['01-29', 0], ['02-03', 0.9], ['02-07', 0.7], ['02-11', 0.15], ['02-17', 0.6], ['02-29', 1]]),
  rose: track([['02-05', 0], ['02-10', 0.85], ['02-14', 1], ['02-17', 0.4], ['02-21', 0]]),
};
type Level = keyof typeof LEVELS;

export type Tree = 'christmas' | 'frosted' | 'budding' | 'catkins';
export type Kit = 'none' | 'green' | 'greenAndGold' | 'presents' | 'opened' | 'cocoa' | 'snowdrops' | 'chocolates' | 'daffodils';
type Species = 'robins' | 'foxes' | 'cupids' | 'hares';

const treeOn = stands<Tree>([['12-01', 'christmas'], ['01-07', 'frosted'], ['02-01', 'budding'], ['02-15', 'catkins']]);
// The presents come one at a time.
const kitOn = stands<Kit>([
  ['12-01', 'none'], ['12-06', 'green'], ['12-13', 'greenAndGold'], ['12-20', 'presents'], ['12-27', 'opened'], ['01-02', 'none'],
  ['01-07', 'cocoa'], ['02-01', 'snowdrops'], ['02-08', 'chocolates'], ['02-15', 'daffodils'],
]);
const speciesOn = stands<Species>([['12-01', 'robins'], ['01-07', 'foxes'], ['02-01', 'robins'], ['02-08', 'cupids'], ['02-15', 'robins'], ['02-22', 'hares']]);
// One of the next animals, or the last of these, on a ledge of its own.
const guestOn = stands<'fox' | 'hare' | null>([['12-01', null], ['01-02', 'fox'], ['01-07', null], ['02-01', 'fox'], ['02-08', null], ['02-15', 'hare'], ['02-22', null]]);
const fireworksOn = stands<boolean>([['12-01', false], ['12-31', true], ['01-02', false]]);

// The accents, level through the days each belongs to and mixed between.
const GOLD: Rgb = [212, 197, 161];
const TEAL: Rgb = [114, 224, 207];
const ROSE: Rgb = [244, 143, 184];
const RUSSET: Rgb = [223, 160, 106];
const ACCENTS = [GOLD, TEAL, ROSE, RUSSET];
const accentAt = track([['12-29', 0], ['01-09', 1], ['01-28', 1], ['02-08', 2], ['02-15', 2], ['02-28', 3]]);

function accentOn(day: number): Rgb {
  const at = accentAt(day);
  const i = Math.min(ACCENTS.length - 2, Math.floor(at));
  return mixRgb(ACCENTS[i], ACCENTS[i + 1], clamp01(at - i));
}

export type Winter = Record<Level, number> & {
  day: number; tree: Tree; kit: Kit; species: Species; guest: 'fox' | 'hare' | null; fireworks: boolean; accent: Rgb;
};

export function winterAt(index: number): Winter {
  const day = Math.max(0, Math.min(LAST_DAY, index));
  const level = (name: Level) => LEVELS[name](day);
  return {
    day,
    snow: level('snow'), frost: level('frost'), icicles: level('icicles'), drip: level('drip'),
    snowdrops: level('snowdrops'), crocuses: level('crocuses'), grass: level('grass'), petals: level('petals'),
    landmark: level('landmark'),
    snowfall: level('snowfall'), aurora: level('aurora'), stars: level('stars'), dawn: level('dawn'), rose: level('rose'),
    tree: treeOn(day), kit: kitOn(day), species: speciesOn(day), guest: guestOn(day), fireworks: fireworksOn(day), accent: accentOn(day),
  };
}

// The moon goes round in 29.5 days, the same every year and full for
// Christmas Eve: how much of it is lit (0 new to 1 full), and whether it is
// still growing.
export function moonAt(day: number): { lit: number; waxing: boolean } {
  const phase = ((day + 21.25) / 29.5) % 1;
  return { lit: (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing: phase < 0.5 };
}

// Winter on a date ("12-22"); one that is not in it gets its first day.
export const winterOn = (date: string): Winter => winterAt(dayIndex(date) ?? 0);
