import { describe, expect, it } from 'vitest';
import { auroraRgb, curtains, PEAK, rays, STILL } from './aurora';

const sky = { width: 220, height: 200 };
const alpha = (now: number) => curtains(sky, now).map((c) => c.opacity);

describe('aurora', () => {
  it('cycles its colour smoothly and comes round again', () => {
    expect(auroraRgb(0)).toEqual(auroraRgb(48000));
    const steps = Array.from({ length: 480 }, (_, i) => auroraRgb(i * 100));
    const jumps = steps.slice(1).map((c, i) => Math.max(...c.map((v, k) => Math.abs(v - steps[i][k]))));
    expect(Math.max(...jumps)).toBeLessThanOrEqual(4);
  });

  it('keeps three curtains, none ever more than PEAK opaque', () => {
    expect(PEAK).toBeLessThanOrEqual(0.65);
    for (const now of Array.from({ length: 200 }, (_, i) => i * 437)) {
      const a = alpha(now);
      expect(a).toHaveLength(3);
      expect(Math.max(...a)).toBeLessThanOrEqual(PEAK);
    }
  });

  it('shimmers its rays slowly and unevenly, edge to edge across the whole sky', () => {
    const a = rays(sky, 0), b = rays(sky, 16);
    a.slice(1).forEach((r, i) => expect(r.x).toBe(a[i].x + a[i].width));
    expect([a[0].x, a.at(-1)!.x + a.at(-1)!.width]).toEqual([0, sky.width]);
    // Each runs into the next: no ray has an edge.
    expect(Math.max(...a.slice(1).map((r, i) => Math.abs(r.opacity - a[i].opacity)))).toBeLessThan(0.4);
    expect(Math.max(...a.map((r, i) => Math.abs(r.opacity - b[i].opacity)))).toBeLessThan(0.02);
  });

  it('changes brightness gradually, never in a jump', () => {
    const frames = Array.from({ length: 600 }, (_, i) => alpha(i * 16));
    const steps = frames.slice(1).flatMap((a, i) => a.map((o, k) => Math.abs(o - frames[i][k])));
    // Under 0.2 a second at most, at 60 frames a second.
    expect(Math.max(...steps)).toBeLessThan(0.2 / 60);
  });

  it('draws inside the sky, and thins out to its sides', () => {
    for (const { folds } of curtains(sky, STILL)) {
      expect(Math.min(...folds.map((f) => f.y))).toBeGreaterThanOrEqual(0);
      expect(Math.max(...folds.map((f) => f.y + f.height))).toBeLessThanOrEqual(sky.height);
      expect(Math.max(folds[0].opacity, folds.at(-1)!.opacity)).toBeLessThan(0.05);
    }
  });
});
