import { describe, expect, it } from 'vitest';
import { rimeOn } from './aurora/frost';
import { snowPath, snowProfile } from './christmas/snow';
import { dropAt, roundedBox, steepTo } from './corners';
import type { Ledge } from './floors';

const ledge = (round?: number): Ledge => ({ left: 100, right: 500, y: 200, base: 400, room: 60, headroom: Infinity, kind: 'card', round });
const RADII = [0, 6, 12, 28, 60];

describe("a card's corners", () => {
  it('curve away at each end and are level between', () => {
    expect(dropAt(ledge(12), 0)).toBe(12);
    expect(dropAt(ledge(12), 400)).toBe(12);
    expect(dropAt(ledge(12), 12)).toBe(0);
    expect(dropAt(ledge(12), 200)).toBe(0);
    expect(dropAt(ledge(), 0)).toBe(0);
    expect(dropAt(ledge(12), steepTo(ledge(12)))).toBeCloseTo(steepTo(ledge(12)));
  });

  it.each(RADII)('have snow that lies on them, never over them, at %ipx', (round) => {
    const samples = snowProfile(7, ledge(round));
    for (const s of samples) expect(s.drop ?? 0).toBeCloseTo(dropAt(ledge(round), s.x), 6);
    // Nothing starts before the corner is level enough, and it tapers to none.
    expect(samples[0].x).toBeGreaterThanOrEqual(steepTo(ledge(round)));
    expect([samples[0].depth, samples.at(-1)!.depth]).toEqual([0, 0]);
    // The underside is the card's own edge: every point of it is on it.
    const [, under] = snowPath(samples).split(`L${samples.at(-1)!.x} ${(samples.at(-1)!.drop ?? 0) - 0}`);
    for (const [, x, y] of (under ?? '').matchAll(/L([\d.]+) ([\d.]+)/g)) expect(Number(y)).toBeCloseTo(dropAt(ledge(round), Number(x)), 6);
  });

  it.each(RADII)('have frost that goes round them at %ipx', (round) => {
    const rim = rimeOn(3, ledge(round), []).d.split('M')[1];
    for (const [, x, y] of rim.matchAll(/([\d.]+) (-?[\d.]+)/g)) expect(Number(y)).toBeCloseTo(dropAt(ledge(round), Number(x)) - 0.5, 1);
  });

  it('are drawn whole, however round', () => {
    expect(roundedBox({ left: 0, right: 40, round: 0 }, 0, 20)).toContain('H40');
    expect(roundedBox({ left: 0, right: 40, round: 99 }, 0, 20)).toContain('A10 10');
  });
});
