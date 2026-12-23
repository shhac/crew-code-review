import { describe, expect, it } from 'vitest';
import { dateOf, dayIndex, DAYS, LAST_DAY, moonAt, yearAt, type Year } from './calendar';
import { easterOf } from './easter';

const ALL = Array.from({ length: DAYS }, (_, i) => i);
const at = (date: string, easter?: string) => yearAt(dayIndex(date) ?? NaN, easter);
const before = (day: number) => yearAt((day + LAST_DAY) % DAYS);
const hex = (rgb: readonly number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
const levels = (year: Year) => Object.entries(year).flatMap(([name, value]) => (name !== 'day' && typeof value === 'number' ? [{ name, value }] : []));

describe("the year's days", () => {
  it('run from 1 December round to 30 November without a gap', () => {
    expect(dayIndex('12-01')).toBe(0);
    expect(dayIndex('01-01')).toBe(31);
    expect(dayIndex('02-29')).toBe(90);
    expect(dayIndex('11-30')).toBe(LAST_DAY);
    for (const day of ALL) expect(dayIndex(dateOf(day))).toBe(day);
  });
  it('are no other days', () => {
    for (const date of ['02-30', '12-32', '04-31', '01-00', '13-01', '', 'nonsense']) expect(dayIndex(date)).toBeNull();
  });
});

describe('how the year changes', () => {
  it('moves every level a little at a time, and across the end of the loop too', () => {
    for (const day of ALL) {
      const last = before(day), now = yearAt(day);
      const was = new Map(levels(last).map(({ name, value }) => [name, value]));
      for (const { name, value } of levels(now)) {
        expect(Math.abs(value - (was.get(name) ?? NaN)), `${name} on ${dateOf(day)}`).toBeLessThanOrEqual(0.26);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      for (const colour of ['accent', 'horizon'] as const) {
        now[colour].forEach((c, i) => expect(Math.abs(c - last[colour][i]), `${colour} on ${dateOf(day)}`).toBeLessThanOrEqual(14));
      }
    }
  });

  it('never swaps more than two things on one day, and always has something new within a fortnight', () => {
    // A guest and the animals it is one of change places as one.
    const swaps = ALL.map((day) => (['tree', 'bank', 'kit', 'species'] as const).filter((k) => yearAt(day)[k] !== before(day)[k]).length);
    expect(Math.max(...swaps)).toBeLessThanOrEqual(2);
    const still = ALL.map((day) => JSON.stringify({ ...yearAt(day), day: 0 }) === JSON.stringify({ ...before(day), day: 0 }));
    const longest = [...still, ...still].reduce(({ run, most }, same) => ({ run: same ? run + 1 : 0, most: Math.max(most, same ? run + 1 : 0) }), { run: 0, most: 0 }).most;
    expect(longest).toBeLessThan(14);
  });

  it('always has something lying or growing on the ledges', () => {
    const ground = ['snow', 'frost', 'snowdrops', 'crocuses', 'grass', 'moss', 'chalk', 'sand', 'straw', 'leaves', 'embers', 'toadstools'] as const;
    for (const day of ALL) expect(Math.max(...ground.map((k) => yearAt(day)[k])), dateOf(day)).toBeGreaterThan(0.2);
  });

  it('keeps the palettes the named sets had on the days they stand for', () => {
    expect(hex(at('12-20').accent)).toBe('#d4c5a1');
    expect(hex(at('01-18').accent)).toBe('#72e0cf');
    expect(hex(at('02-12').accent)).toBe('#f48fb8');
    expect(hex(at('08-12').accent)).toBe('#4f8fe8');
    expect(hex(at('10-28').accent)).toBe('#ff8f2e');
  });

  it('goes from Christmas to Valentine to the first hares', () => {
    expect(at('12-22')).toMatchObject({ tree: 'christmas', kit: 'presents', species: 'robins', guest: null, fireworks: false });
    expect(at('12-31')).toMatchObject({ kit: 'opened', snowfall: 0, fireworks: true });
    expect(at('01-04')).toMatchObject({ tree: 'christmas', kit: 'none', species: 'robins', guest: 'fox' });
    expect(at('01-20')).toMatchObject({ tree: 'snowy', kit: 'cocoa', species: 'foxes', aurora: 1, frost: 1, snowdrops: 0 });
    expect(at('02-14')).toMatchObject({ tree: 'buds', kit: 'chocolates', species: 'cupids', petals: 1, snow: 0, icicles: 0, drift: 0 });
    expect(at('02-28')).toMatchObject({ species: 'hares', guest: null, petals: 0 });
  });

  it('goes on through spring and summer to the fires of autumn', () => {
    expect(at('04-28')).toMatchObject({ species: 'bees', tree: 'spring', bank: 'spring', kit: 'bluebells' });
    expect(at('07-08')).toMatchObject({ species: 'pigeons', chalk: 1, bank: 'summer', kit: 'strawberries' });
    expect(at('08-12')).toMatchObject({ species: 'gulls', sand: 1, meteors: 1, kit: 'seaside' });
    expect(at('10-31')).toMatchObject({ species: 'spiders', bats: 1, webs: 1, kit: 'pumpkins', bank: 'autumn' });
    expect(at('11-05')).toMatchObject({ species: 'hedgehogs', embers: 1, fireworks: true, kit: 'bonfire' });
    expect(at('11-30')).toMatchObject({ species: 'robins', tree: 'bare' });
  });
});

describe('Easter', () => {
  it('is worked out for the year it is', () => {
    const known = [[2024, '03-31'], [2025, '04-20'], [2026, '04-05'], [2027, '03-28'], [2038, '04-25'], [2285, '03-22']] as const;
    for (const [year, sunday] of known) expect(easterOf(year)).toBe(sunday);
  });

  it('has its rabbits, basket and eggs wherever it falls', () => {
    const sundays = Array.from({ length: 35 }, (_, i) => dateOf((dayIndex('03-22') ?? NaN) + i));
    for (const sunday of sundays) {
      expect(at(sunday, sunday), sunday).toMatchObject({ species: 'rabbits', guest: null, kit: 'basket', eggs: true });
      expect(ALL.filter((day) => yearAt(day, sunday).eggs)).toHaveLength(4);
      // Never the same animals twice over.
      for (const day of ALL) {
        const { species, guest } = yearAt(day, sunday);
        expect(guest && `${guest}s` === species, `${dateOf(day)}, Easter ${sunday}`).toBeFalsy();
      }
    }
  });
});

it('has a moon that waxes, fills and wanes', () => {
  const lit = ALL.map((d) => moonAt(d).lit);
  expect(Math.max(...lit)).toBeGreaterThan(0.98);
  expect(Math.min(...lit)).toBeLessThan(0.02);
  // Full for Christmas Eve, on the wane by New Year.
  expect(moonAt(23).lit).toBeGreaterThan(0.97);
  expect(moonAt(15).waxing).toBe(true);
  expect(moonAt(30).waxing).toBe(false);
  // Full while it hangs low for the harvest.
  const low = ALL.filter((d) => yearAt(d).harvest === 1);
  expect(Math.max(...low.map((d) => moonAt(d).lit))).toBeGreaterThan(0.97);
});
