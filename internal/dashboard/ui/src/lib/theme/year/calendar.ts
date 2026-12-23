import { mixRgb, type Rgb } from '../aurora/aurora';
import { clamp01 } from '../math';

// The year by the day: a loop from 1 December round to 30 November, each part
// of the scene on dates of its own, so they overlap and nothing changes
// together. Everything here is a pure function of the day, and of where
// Easter falls. Why it runs like this is in
// design-docs/decisions/2026-12-the-year-loop.md.

// Days into the loop: 1 December is 0. Leap years only: in any other,
// nobody opens the page on 29 February.
const MONTHS = [
  ['12', 31], ['01', 31], ['02', 29], ['03', 31], ['04', 30], ['05', 31], ['06', 30], ['07', 31], ['08', 31], ['09', 30], ['10', 31], ['11', 30],
] as const;
const starts = MONTHS.map(([month, days], i) => ({ month, days, start: MONTHS.slice(0, i).reduce((sum, [, d]) => sum + d, 0) }));
export const DAYS = 366;
export const LAST_DAY = DAYS - 1;

export function dayIndex(date: string): number | null {
  const month = starts.find((m) => m.month === date.slice(0, 2));
  const day = Number(date.slice(3));
  return month && day >= 1 && day <= month.days ? month.start + day - 1 : null;
}

export function dateOf(index: number): string {
  const { month, start } = starts.filter((m) => m.start <= index).at(-1) ?? starts[0];
  return `${month}-${String(index - start + 1).padStart(2, '0')}`;
}

// A date in a track below; a wrong one is a mistake in this file.
function on(date: string): number {
  const index = dayIndex(date);
  if (index === null) throw new Error(`${date} is not a date`);
  return index;
}

// What something is through the year: its value on the dates given, mixed
// between them, and on round the end of the loop to the first of them.
type Dated<T> = readonly (readonly [date: string, value: T])[];
const eased = <T>(points: Dated<T>, mix: (a: T, b: T, k: number) => T) => {
  // Listed as it happens, which may be from before the loop's first day.
  const dated = points.map(([date, value]) => ({ at: on(date), value })).sort((a, b) => a.at - b.at);
  const first = dated[0], last = dated[dated.length - 1];
  const round = [{ ...last, at: last.at - DAYS }, ...dated, { ...first, at: first.at + DAYS }];
  return (day: number): T => {
    const next = Math.max(1, round.findIndex((p) => p.at >= day));
    const a = round[next - 1], b = round[next];
    return mix(a.value, b.value, (day - a.at) / (b.at - a.at));
  };
};
const track = (points: Dated<number>) => eased(points, (a, b, k) => a + (b - a) * k);
const colours = (points: Dated<Rgb>) => eased(points, mixRgb);

// What is standing from each date until the next one's.
const stands = <const T>(points: Dated<T>) => {
  const dated = points.map(([date, value]) => ({ at: on(date), value }));
  return (day: number): T => (dated.filter((p) => p.at <= day).at(-1) ?? dated[dated.length - 1]).value;
};

// 0 none of it to 1 as much as there ever is.
const LEVELS = {
  // On the ledges: winter,
  snow: track([['11-28', 0], ['12-01', 0.25], ['12-12', 0.6], ['12-24', 0.95], ['12-31', 1], ['01-06', 0.65], ['01-14', 0.45], ['01-30', 0.4], ['02-04', 0.2], ['02-09', 0]]),
  frost: track([['12-08', 0], ['12-20', 0], ['01-02', 0.3], ['01-08', 1], ['01-29', 1], ['02-04', 0.25], ['02-08', 0], ['11-09', 0], ['11-17', 0.4], ['11-30', 0.3]]),
  icicles: track([['12-04', 0], ['12-15', 0.45], ['12-31', 0.65], ['01-10', 1], ['01-30', 1], ['02-04', 0.55], ['02-10', 0]]),
  drip: track([['01-27', 0], ['02-01', 0.6], ['02-05', 1], ['02-12', 0]]),
  // what comes up through it, and after it,
  snowdrops: track([['01-27', 0], ['02-03', 0.4], ['02-08', 0.8], ['02-20', 1], ['02-29', 0.7], ['03-14', 0]]),
  crocuses: track([['02-09', 0], ['02-16', 0.6], ['02-23', 1], ['03-10', 0.7], ['03-20', 0]]),
  daffodils: track([['02-26', 0], ['03-12', 0.8], ['03-20', 1], ['04-06', 0.8], ['04-20', 0]]),
  primroses: track([['03-26', 0], ['04-08', 0.9], ['04-22', 1], ['05-08', 0]]),
  daisies: track([['05-24', 0], ['06-08', 0.8], ['06-20', 1], ['07-10', 0.5], ['07-24', 0]]),
  blackberries: track([['08-24', 0], ['09-06', 0.8], ['09-16', 1], ['10-02', 0]]),
  toadstools: track([['09-14', 0], ['10-02', 0.8], ['10-16', 1], ['10-31', 0.7], ['11-12', 0]]),
  grass: track([['02-14', 0], ['02-29', 0.7], ['03-14', 1], ['04-26', 1], ['05-12', 0.5], ['06-10', 0.7], ['07-01', 0.35], ['07-14', 0.3], ['08-26', 0.35], ['09-06', 0]]),
  moss: track([['04-20', 0], ['05-02', 0.8], ['05-08', 1], ['05-26', 1], ['06-12', 0]]),
  // what people leave on it,
  bunting: track([['05-31', 0], ['06-07', 1], ['06-27', 1], ['07-03', 0]]),
  chalk: track([['06-26', 0], ['07-01', 1], ['07-14', 1], ['07-20', 0]]),
  sand: track([['07-15', 0], ['07-26', 0.7], ['08-08', 1], ['08-26', 1], ['09-05', 0]]),
  straw: track([['08-27', 0], ['09-04', 0.8], ['09-12', 1], ['10-06', 0.7], ['10-20', 0]]),
  webs: track([['10-10', 0], ['10-20', 0.6], ['10-27', 1], ['10-31', 1], ['11-05', 0]]),
  embers: track([['10-30', 0], ['11-02', 0.6], ['11-05', 1], ['11-08', 0.7], ['11-13', 0]]),
  // and what falls on it.
  petals: track([['02-04', 0], ['02-08', 0.8], ['02-14', 1], ['02-17', 0.4], ['02-20', 0]]),
  leaves: track([['09-18', 0], ['10-04', 0.4], ['10-20', 0.9], ['11-08', 1], ['11-20', 0.6], ['12-02', 0]]),
  // The snow on the machine's own landmark, heaped up and melted away.
  drift: track([['11-28', 0], ['12-01', 0.45], ['12-12', 1], ['01-30', 1], ['02-05', 0.6], ['02-11', 0]]),
  // In the rail's sky.
  snowfall: track([['11-29', 0], ['12-01', 0.4], ['12-14', 1], ['12-24', 1], ['12-28', 0]]),
  aurora: track([['01-01', 0], ['01-04', 0.35], ['01-09', 1], ['01-28', 1], ['02-02', 0]]),
  stars: track([['12-01', 0.8], ['12-27', 1], ['01-28', 1], ['02-04', 0.5], ['02-29', 0.3], ['04-10', 0.35], ['06-14', 0.15], ['07-20', 0.3], ['08-12', 0.9], ['09-15', 0.7], ['10-10', 0.4], ['11-08', 0.7]]),
  dawn: track([['01-29', 0], ['02-03', 0.9], ['02-07', 0.7], ['02-11', 0.15], ['02-17', 0.6], ['02-29', 1], ['03-22', 0.7], ['04-14', 0.3], ['05-04', 0.9], ['05-24', 0.6], ['06-06', 0]]),
  rose: track([['02-05', 0], ['02-10', 0.85], ['02-14', 1], ['02-17', 0.4], ['02-21', 0]]),
  evening: track([['05-26', 0], ['06-14', 1], ['07-16', 1], ['08-14', 0.7], ['09-08', 0.4], ['10-04', 0]]),
  clouds: track([['02-24', 0], ['03-08', 1], ['04-22', 1], ['05-12', 0.5], ['06-10', 0.3], ['07-10', 0.2], ['08-10', 0.35], ['09-10', 0.3], ['10-10', 0.7], ['11-12', 0.7], ['12-04', 0]]),
  rain: track([['03-28', 0], ['04-04', 0.8], ['04-22', 1], ['05-02', 0]]),
  mist: track([['09-22', 0], ['10-08', 1], ['10-22', 0.7], ['11-04', 0.2], ['11-18', 0.6], ['11-28', 0]]),
  fireflies: track([['05-30', 0], ['06-14', 1], ['07-04', 0.8], ['07-16', 0]]),
  meteors: track([['07-30', 0], ['08-11', 1], ['08-15', 1], ['08-26', 0]]),
  bats: track([['10-10', 0], ['10-24', 1], ['10-31', 1], ['11-05', 0]]),
  falling: track([['09-22', 0], ['10-06', 0.4], ['10-24', 1], ['11-10', 0.8], ['11-20', 0]]),
  // How low and large the moon hangs.
  harvest: track([['09-03', 0], ['09-10', 1], ['09-18', 1], ['09-26', 0]]),
  // How much of the foot of the page the season lights.
  glow: track([['02-20', 0], ['03-10', 1], ['11-08', 1], ['11-20', 0]]),
} satisfies Record<string, (day: number) => number>;
type Level = keyof typeof LEVELS;

export type Tree = 'christmas' | 'snowy' | 'bare' | 'buds' | 'catkins' | 'spring' | 'summer' | 'autumn' | 'late';
const treeOn = stands<Tree>([
  ['12-01', 'christmas'], ['01-06', 'snowy'], ['01-31', 'bare'], ['02-07', 'buds'], ['02-19', 'catkins'], ['04-08', 'spring'], ['05-12', 'summer'],
  ['09-18', 'autumn'], ['10-22', 'late'], ['11-10', 'bare'],
]);
export type Bank = 'spring' | 'summer' | 'autumn';
const bankOn = stands<Bank>([['01-15', 'spring'], ['06-08', 'summer'], ['09-16', 'autumn']]);

export type Kit = 'none' | 'green' | 'greenAndGold' | 'presents' | 'opened' | 'cocoa' | 'snowdrops' | 'chocolates' | 'daffodilBuds' | 'daffodils'
  | 'basket' | 'bluebells' | 'cake' | 'strawberries' | 'seaside' | 'scarecrow' | 'pumpkins' | 'bonfire' | 'woodpile';
// The presents come one at a time.
const kitOn = stands<Kit>([
  ['12-01', 'none'], ['12-06', 'green'], ['12-13', 'greenAndGold'], ['12-20', 'presents'], ['12-27', 'opened'], ['01-02', 'none'],
  ['01-09', 'cocoa'], ['02-01', 'snowdrops'], ['02-08', 'chocolates'], ['02-15', 'daffodilBuds'], ['03-04', 'daffodils'], ['04-22', 'bluebells'],
  ['06-03', 'cake'], ['06-29', 'strawberries'], ['07-18', 'seaside'], ['09-01', 'scarecrow'], ['10-10', 'pumpkins'], ['11-01', 'bonfire'], ['11-11', 'woodpile'],
]);

export type Species = 'robins' | 'foxes' | 'cupids' | 'hares' | 'rabbits' | 'bees' | 'pigeons' | 'gulls' | 'crows' | 'spiders' | 'hedgehogs';
const speciesOn = stands<Species>([
  ['12-01', 'robins'], ['01-07', 'foxes'], ['02-01', 'robins'], ['02-08', 'cupids'], ['02-15', 'robins'], ['02-22', 'hares'], ['04-01', 'rabbits'],
  ['04-26', 'bees'], ['06-08', 'pigeons'], ['07-17', 'gulls'], ['09-02', 'crows'], ['10-16', 'spiders'], ['11-01', 'hedgehogs'], ['11-24', 'robins'],
]);
// One of the next animals, or the last of these, on a ledge of its own.
export type Guest = 'fox' | 'hare' | 'rabbit' | 'pigeon' | 'gull' | 'crow';
const guestOn = stands<Guest | null>([
  ['12-01', null], ['01-02', 'fox'], ['01-07', null], ['02-01', 'fox'], ['02-08', null], ['02-15', 'hare'], ['02-22', null], ['03-25', 'rabbit'], ['04-01', 'hare'], ['04-08', null],
  ['06-01', 'pigeon'], ['06-08', null], ['07-11', 'gull'], ['07-17', 'pigeon'], ['07-22', null], ['08-26', 'crow'], ['09-02', 'gull'], ['09-07', null],
]);
const fireworksOn = stands<boolean>([['12-01', false], ['12-31', true], ['01-02', false], ['11-02', true], ['11-09', false]]);

// The accents, level through the days each belongs to and mixed between.
// Each is clear of the default lime, the info blue, the warning amber and the
// bad ink's salmon, which mean something on the page.
const GOLD: Rgb = [212, 197, 161];
const TEAL: Rgb = [114, 224, 207];
const ROSE: Rgb = [244, 143, 184];
const RUSSET: Rgb = [223, 160, 106];
const LILAC: Rgb = [196, 168, 242];
const VIOLET: Rgb = [155, 156, 244];
const RASPBERRY: Rgb = [232, 112, 159];
const OPTIC: Rgb = [221, 232, 90];
const SEA: Rgb = [79, 143, 232];
const BLACKBERRY: Rgb = [195, 155, 224];
const PUMPKIN: Rgb = [255, 143, 46];
const SPARKLER: Rgb = [244, 194, 91];
const accentOn = colours([
  ['12-01', GOLD], ['12-29', GOLD], ['01-09', TEAL], ['01-28', TEAL], ['02-08', ROSE], ['02-15', ROSE], ['02-28', RUSSET], ['03-24', RUSSET],
  ['04-03', LILAC], ['04-22', LILAC], ['05-04', VIOLET], ['05-28', VIOLET], ['06-08', RASPBERRY], ['06-22', RASPBERRY], ['07-02', OPTIC], ['07-13', OPTIC],
  ['07-24', SEA], ['08-26', SEA], ['09-05', BLACKBERRY], ['09-28', BLACKBERRY], ['10-14', PUMPKIN], ['10-31', PUMPKIN], ['11-05', SPARKLER], ['11-14', SPARKLER], ['11-28', GOLD],
]);
// The sky down at the horizon, and high over it: blue in winter, violet as
// the evenings draw out, plum and umber in autumn.
const horizonOn = colours([
  ['12-01', [27, 58, 76]], ['02-20', [27, 58, 76]], ['03-20', [38, 68, 90]], ['05-10', [48, 62, 104]], ['06-18', [66, 62, 104]], ['07-24', [40, 82, 112]],
  ['08-28', [52, 66, 104]], ['09-16', [68, 52, 84]], ['10-20', [62, 46, 56]], ['11-05', [40, 40, 62]], ['11-24', [30, 54, 72]],
]);

export type Year = Record<Level, number> & {
  day: number; tree: Tree; bank: Bank; kit: Kit; species: Species; guest: Guest | null; eggs: boolean; fireworks: boolean; accent: Rgb; horizon: Rgb;
};

const isLevel = (name: string): name is Level => name in LEVELS;
const levelsAt = (day: number) => Object.keys(LEVELS).filter(isLevel).reduce((all, name) => ({ ...all, [name]: LEVELS[name](day) }), {} as Record<Level, number>);

// Easter moves about by a month: the rabbits and the basket are there for
// it wherever it falls, and the eggs from Good Friday to Easter Monday.
function easterAt(day: number, sunday: number) {
  const since = day - sunday;
  return { rabbits: since >= -5 && since <= 3, basket: since >= -10 && since <= 5, eggs: since >= -2 && since <= 1 };
}

export function yearAt(index: number, easter = '04-05'): Year {
  const day = Math.max(0, Math.min(LAST_DAY, index));
  const spring = easterAt(day, on(easter));
  const species = spring.rabbits ? 'rabbits' : speciesOn(day);
  const guest = spring.rabbits ? null : guestOn(day);
  return {
    ...levelsAt(day),
    day, tree: treeOn(day), bank: bankOn(day), kit: spring.basket ? 'basket' : kitOn(day), species,
    guest: guest === 'rabbit' && species === 'rabbits' ? null : guest,
    eggs: spring.eggs, fireworks: fireworksOn(day), accent: accentOn(day), horizon: horizonOn(day),
  };
}

// The moon goes round in 29.5 days, the same every year, full for Christmas
// Eve and so for the harvest: how much of it is lit (0 new to 1 full), and whether it is
// still growing.
export function moonAt(day: number): { lit: number; waxing: boolean } {
  const phase = ((day + 21.25) / 29.5) % 1;
  return { lit: (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing: phase < 0.5 };
}

// The scene on a date ("12-22"); one that is not a date gets the first day.
export const yearOn = (date: string, easter?: string): Year => yearAt(dayIndex(date) ?? 0, easter);

// Between two amounts, for a piece that comes in over part of a level.
export const share = (level: number, from: number, to: number) => clamp01((level - from) / (to - from));
