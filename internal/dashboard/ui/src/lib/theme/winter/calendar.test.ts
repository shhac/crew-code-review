import { describe, expect, it } from 'vitest';
import { dateOf, dayIndex, LAST_DAY, moonAt, winterAt } from './calendar';

const DAYS = Array.from({ length: LAST_DAY + 1 }, (_, i) => i);
const at = (date: string) => winterAt(dayIndex(date) ?? NaN);
const hex = (rgb: readonly number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

describe("winter's days", () => {
  it('runs from 1 December to 29 February without a gap', () => {
    expect(dayIndex('12-01')).toBe(0);
    expect(dayIndex('12-31')).toBe(30);
    expect(dayIndex('01-01')).toBe(31);
    expect(dayIndex('02-29')).toBe(LAST_DAY);
    for (const day of DAYS) expect(dayIndex(dateOf(day))).toBe(day);
  });
  it('knows no other days', () => {
    for (const date of ['11-30', '03-01', '02-30', '12-32', '01-00', '', 'nonsense']) expect(dayIndex(date)).toBeNull();
  });
});

describe('how winter changes', () => {
  it('moves every level a little at a time, so no day looks sprung on the last', () => {
    for (const day of DAYS.slice(1)) {
      const before = winterAt(day - 1), now = winterAt(day);
      for (const [name, value] of Object.entries(now)) {
        const last = Object.entries(before).find(([n]) => n === name)?.[1];
        if (name === 'day' || typeof value !== 'number' || typeof last !== 'number') continue;
        expect(Math.abs(value - last), `${name} on ${dateOf(day)}`).toBeLessThanOrEqual(0.26);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      now.accent.forEach((c, i) => expect(Math.abs(c - before.accent[i]), `accent on ${dateOf(day)}`).toBeLessThanOrEqual(14));
    }
  });
  it('changes something on nearly every day, and never everything at once', () => {
    const swaps = DAYS.slice(1).map((day) => {
      const a = winterAt(day - 1), b = winterAt(day);
      return (['tree', 'kit', 'species'] as const).filter((k) => a[k] !== b[k]).length;
    });
    const same = DAYS.slice(1).filter((day) => JSON.stringify({ ...winterAt(day), day: 0 }) === JSON.stringify({ ...winterAt(day - 1), day: 0 }));
    expect(swaps.filter((n) => n > 0).length).toBeGreaterThanOrEqual(9);
    expect(same.length).toBeLessThan(DAYS.length / 4);
  });
  it('keeps the palettes the named sets had on the days they stand for', () => {
    expect(hex(at('12-20').accent)).toBe('#d4c5a1');
    expect(hex(at('01-18').accent)).toBe('#72e0cf');
    expect(hex(at('02-12').accent)).toBe('#f48fb8');
  });
  it('goes from Christmas to Valentine to the first hares', () => {
    expect(at('12-22')).toMatchObject({ tree: 'christmas', kit: 'presents', species: 'robins', guest: null, fireworks: false });
    expect(at('12-31')).toMatchObject({ kit: 'opened', snowfall: 0, fireworks: true });
    expect(at('01-04')).toMatchObject({ tree: 'christmas', kit: 'none', species: 'robins', guest: 'fox' });
    expect(at('01-20')).toMatchObject({ tree: 'frosted', kit: 'cocoa', species: 'foxes', aurora: 1, frost: 1, snowdrops: 0 });
    expect(at('02-03')).toMatchObject({ tree: 'budding', kit: 'snowdrops', species: 'robins', guest: 'fox' });
    expect(at('02-14')).toMatchObject({ kit: 'chocolates', species: 'cupids', petals: 1, snow: 0, icicles: 0 });
    expect(at('02-18')).toMatchObject({ tree: 'catkins', kit: 'daffodils', species: 'robins', guest: 'hare' });
    expect(at('02-28')).toMatchObject({ species: 'hares', guest: null, petals: 0 });
  });
});

it('has a moon that waxes, fills and wanes', () => {
  const lit = DAYS.map((d) => moonAt(d).lit);
  expect(Math.max(...lit)).toBeGreaterThan(0.98);
  expect(Math.min(...lit)).toBeLessThan(0.02);
  // Full for Christmas Eve, on the wane by New Year.
  expect(moonAt(23).lit).toBeGreaterThan(0.97);
  expect(moonAt(15).waxing).toBe(true);
  expect(moonAt(30).waxing).toBe(false);
});
