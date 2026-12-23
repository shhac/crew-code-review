import { describe, expect, it } from 'vitest';
import { BAT, BIRD, CELL, FRAMES, shapesAt, strip, wingAt } from './wingbeat';

const beat = Array.from({ length: FRAMES }, (_, i) => i / FRAMES);
const long = (a: { f: number; u: number; o: number }, b: typeof a) => Math.hypot(a.f - b.f, a.u - b.u, a.o - b.o);
const species = [['bird', BIRD], ['bat', BAT]] as const;

describe.each(species)('a %s in flight', (_, s) => {
  it('keeps its bones the length they are, whatever the wing does', () => {
    for (const t of beat) {
      const { shoulder, wrist, tip } = wingAt(s, t);
      expect(long(shoulder, wrist)).toBeCloseTo(s.arm);
      expect(long(wrist, tip)).toBeCloseTo(s.hand);
    }
  });

  it('comes up folded and goes down spread', () => {
    const wrists = beat.map((t) => wingAt(s, t).wrist.u);
    const level = (Math.max(...wrists) + Math.min(...wrists)) / 2;
    // How far out the wing reaches as its arm passes the middle, each way.
    const reachPassing = (rising: boolean) => {
      const going = beat.filter((t) => wingAt(s, t + 0.01).wrist.u > wingAt(s, t).wrist.u === rising);
      const off = (t: number) => Math.abs(wingAt(s, t).wrist.u - level);
      return wingAt(s, going.reduce((a, b) => (off(b) < off(a) ? b : a))).tip.o;
    };
    expect(reachPassing(true)).toBeLessThan(0.8 * reachPassing(false));
  });

  it('turns its hand over after its arm at the top and the bottom', () => {
    const at = (height: (t: number) => number, pick: (...v: number[]) => number) => {
      const all = beat.map(height);
      return all.indexOf(pick(...all));
    };
    const after = (a: number, b: number) => (b - a + FRAMES) % FRAMES;
    for (const pick of [Math.max, Math.min]) {
      const lag = after(at((t) => wingAt(s, t).wrist.u, pick), at((t) => wingAt(s, t).tip.u, pick));
      expect(lag).toBeGreaterThan(0);
      expect(lag).toBeLessThan(FRAMES / 4);
    }
  });

  it('stays inside its own frame, so none of it shows in the next', () => {
    const edge = 0.05;
    for (const p of beat.flatMap((t) => shapesAt(s, t).flat())) {
      expect(p.x + CELL.x).toBeGreaterThan(edge);
      expect(p.x + CELL.x).toBeLessThan(CELL.width - edge);
      expect(p.y + CELL.y).toBeGreaterThan(edge);
      expect(p.y + CELL.y).toBeLessThan(CELL.height - edge);
    }
  });

  it('never jumps from one frame to the next, round the end of the beat too', () => {
    const steps = beat.flatMap((t) => {
      const next = shapesAt(s, t + 1 / FRAMES).flat();
      return shapesAt(s, t).flat().map((p, i) => Math.hypot(next[i].x - p.x, next[i].y - p.y));
    });
    expect(Math.max(...steps)).toBeLessThan(0.45);
  });

  it('ends its strip on the frame it starts with', () => {
    const outlines = strip(s).split('M').slice(1);
    const each = outlines.length / (FRAMES + 1);
    expect(each).toBe(shapesAt(s, 0).length);
    const first = Number(outlines[0].split(' ')[0]), last = Number(outlines[each * FRAMES].split(' ')[0]);
    expect(last - first).toBeCloseTo(FRAMES * CELL.width, 2);
  });
});
