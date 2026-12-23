import { describe, expect, it } from 'vitest';
import { dayIndex } from './calendar';
import { daylightAt, hourAt, hourOf } from './daylight';

const on = (date: string) => dayIndex(date) ?? 0;
const MINUTE = 60_000;
const phase = (hour: number) => Math.floor(hour / 6);

describe('the hour in the scene', () => {
  it('goes round in well under an hour, on and on', () => {
    expect(hourAt(0)).toBe(0);
    expect(hourAt(21.5 * MINUTE)).toBeCloseTo(12);
    expect(hourAt(43 * MINUTE)).toBe(0);
    expect(hourAt(Date.UTC(2026, 11, 23, 9))).toBeLessThan(24);
  });

  it('is at every part of the day over a working day of looks on the hour, or on the half', () => {
    for (const past of [0, 30]) {
      const seen = Array.from({ length: 9 }, (_, i) => phase(hourAt(Date.UTC(2026, 11, 23, 9 + i, past))));
      expect(new Set(seen).size, `at ${past} past`).toBe(4);
    }
  });

  it('can be asked for as a time, and is not taken from anything else', () => {
    expect(hourOf('18:30')).toBe(18.5);
    expect(hourOf('00:00')).toBe(0);
    for (const not of [null, '', 'dusk', '24:00', '12:60', '9:00']) expect(hourOf(not), String(not)).toBeNull();
  });
});

describe('daylight', () => {
  it('is dark at midnight and light at noon all year, with one of the sun and moon up', () => {
    for (let day = 0; day < 366; day += 5) {
      expect(daylightAt(day, 0)).toMatchObject({ light: 0, night: 1, dawn: 0, dusk: 0, sun: null });
      expect(daylightAt(day, 12)).toMatchObject({ light: 1, night: 0, dawn: 0, dusk: 0, moon: null });
      expect(daylightAt(day, 12).sun).toBeCloseTo(0.5);
      expect(daylightAt(day, 0).moon).toBeCloseTo(0.5);
    }
  });

  it('is long in June and short in December', () => {
    const lit = (date: string) => Array.from({ length: 240 }, (_, i) => daylightAt(on(date), i / 10).light).reduce((a, b) => a + b) / 10;
    expect(lit('12-21')).toBeCloseTo(8, 0);
    expect(lit('06-21')).toBeCloseTo(16.5, 0);
    expect(lit('03-21')).toBeCloseTo(12.2, 0);
  });

  it('colours the sky at sunrise and again at sunset, never both', () => {
    const [morning, evening] = [daylightAt(on('12-21'), 8), daylightAt(on('12-21'), 16)];
    expect(morning).toMatchObject({ dawn: 1, dusk: 0 });
    expect(evening).toMatchObject({ dawn: 0, dusk: 1 });
  });

  it('never jumps, round the end of the night included', () => {
    for (const date of ['12-21', '03-21', '06-21']) {
      for (let i = 0; i < 480; i++) {
        const [a, b] = [daylightAt(on(date), i / 20), daylightAt(on(date), ((i + 1) % 480) / 20)];
        for (const key of ['light', 'dawn', 'dusk'] as const) expect(Math.abs(a[key] - b[key]), `${date} ${key} at ${i / 20}`).toBeLessThan(0.06);
      }
    }
  });
});
