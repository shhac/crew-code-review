import { describe, expect, it } from 'vitest';
import { choosePerch, ROBIN } from '../../christmas/perch';
import { snowProfile } from './snow';
import { reconcileSnow, renderSnow } from './wipe';
import type { Ledge } from '../../floors';

const ledge: Ledge = { left: 100, right: 400, y: 150, base: 300, room: 80, headroom: Infinity, kind: 'card' };
describe('still Christmas geometry', () => {
  it('clips, tapers, leaves gaps and stays above the edge within clearance', () => {
    const samples = snowProfile(7, ledge);
    expect(samples[0]).toEqual({ x: 3, depth: 0 });
    expect(samples.at(-1)).toEqual({ x: 297, depth: 0 });
    expect(Math.min(...samples.filter((s) => s.x > 30 && s.x < 270).map((s) => s.depth))).toBeLessThan(6);
    expect(samples.some((s) => s.depth > 3)).toBe(true);
    for (const s of samples) expect(s.depth).toBeGreaterThanOrEqual(0);
    for (const room of [5, 8, 20, Infinity]) {
      for (const s of snowProfile(7, { ...ledge, room })) expect(s.depth).toBeLessThanOrEqual(Math.min(12, room - 4));
    }
    expect(snowProfile(7, { ...ledge, room: 4 })).toEqual([]);
    expect(Math.max(...snowProfile(7, { ...ledge, kind: 'heading' }).map((s) => s.depth))).toBeLessThanOrEqual(6);
  });
  it('thaws in patches: some lumps go bare while others are still deep', () => {
    const lying = (amount: number) => snowProfile(7, { ...ledge, right: 1300 }, { amount });
    const bare = (amount: number) => lying(amount).filter((s) => s.x > 20 && s.x < 1180 && s.depth === 0).length;
    expect(bare(0.3)).toBeGreaterThan(bare(0.8) + 100);
    expect(Math.max(...lying(0.3).map((s) => s.depth))).toBeGreaterThan(4);
    expect(lying(0)).toEqual([]);
  });
  it('lies no deeper than what hangs over it leaves', () => {
    const under = snowProfile(7, ledge, { clear: (x) => (x > 100 && x < 200 ? 2 : Infinity) });
    expect(Math.max(...under.filter((s) => s.x > 100 && s.x < 200).map((s) => s.depth))).toBeLessThanOrEqual(2);
    expect(under.filter((s) => s.x < 90)).toEqual(snowProfile(7, ledge).filter((s) => s.x < 90));
    expect(snowProfile(7, ledge, { clear: () => -5 }).every((s) => s.depth === 0)).toBe(true);
  });
  it('preserves local profiles on scroll and overlapping samples on resize', () => {
    const samples = snowProfile(3, ledge);
    expect(snowProfile(3, { ...ledge, left: 120, right: 420, y: 50 })).toEqual(samples);
    const wider = snowProfile(3, { ...ledge, right: 500 });
    expect(wider.filter((s) => s.x < 270)).toEqual(samples.filter((s) => s.x < 270));
    expect(snowProfile(4, ledge)).not.toEqual(samples);
  });
  it('reserves a twenty-pixel patch at the feet', () => {
    expect(renderSnow(reconcileSnow(new Map([[7, ledge]])).get(7)!, 0, 60).filter((s) => Math.abs(s.x - 60) <= 10).every((s) => s.depth === 0)).toBe(true);
  });
  it('retains a safe local perch, relocates invalid ones and hides without a perch', () => {
    const floors = new Map([[1, ledge]]);
    const perch = choosePerch(floors, 800, 600);
    expect(perch).toEqual({ floor: 1, x: 24, dir: 1 });
    expect(choosePerch(new Map([[1, { ...ledge, y: 80 }]]), 800, 600, perch)).toEqual(perch);
    expect(choosePerch(new Map([[2, ledge]]), 800, 600, perch)?.floor).toBe(2);
    expect(choosePerch(new Map([[1, { ...ledge, room: 24 }]]), 800, 600, perch)).toBe(perch);
    for (const f of [{ ...ledge, headroom: 19 }, { ...ledge, y: 30 }, { ...ledge, left: 900, right: 1200 }]) {
      expect(choosePerch(new Map([[1, f]]), 800, 600)).toBeNull();
    }
    expect(choosePerch(new Map(), 800, 600, perch)).toBeNull();
  });
  it('keeps the untrimmed cell and mirrored foot anchor', () => {
    expect(ROBIN.width).toBeCloseTo(44.8);
    expect(ROBIN.height).toBeCloseTo(39.2);
    expect(ROBIN.anchorX).toBeCloseTo(22.4);
    expect(ROBIN.anchorY).toBeCloseTo(35.735);
    expect(ROBIN.width - ROBIN.anchorX).toBe(ROBIN.anchorX);
  });
});
