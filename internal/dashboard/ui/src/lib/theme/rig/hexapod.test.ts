import { describe, expect, it } from 'vitest';
import { cycleLength } from '../spidergait';
import { stepsOf } from './gait';
import { airGoals, bonesOf, insectGait, legLayers, podAlong, sprawledLimb, standingGoals, walkingGoals, type InsectGait, type InsectLeg, type LegLook } from './hexapod';
import type { Goal } from './skeleton/types';

const GROUND = 13.5;
const leg = (pair: InsectLeg['pair'], far: boolean, x: number, reach: number, lean: number): InsectLeg =>
  ({ pair, far, hip: { x, y: 8.6 }, coxa: 0, femur: 2.3, tibia: 2.3, tarsus: 2, reach, track: 1, lean, curl: 20 });
// Near and far of each pair, fore to hind.
const LEGS: InsectLeg[] = [
  leg('fore', false, 14.6, 4, 40), leg('fore', true, 14.3, 2.6, 40),
  leg('mid', false, 13.3, 2.4, 35), leg('mid', true, 12.8, 0.6, 30),
  leg('hind', false, 10.5, -3.6, 40), leg('hind', true, 9.9, -4, 45),
];
const hips = LEGS.map((l) => l.hip);
const KNEE = { min: 25, max: 172 };
// Each leg posed toward its goal, as a skeleton poses it.
const posed = (goals: readonly Goal[]) => goals.map((goal, i) => {
  if (goal.kind !== 'plant') throw new Error('an insect plants its feet');
  return sprawledLimb({ ...LEGS[i], knee: KNEE }, hips[i], goal.at, goal.step, goal.walksOn?.kind === 'toes' ? goal.walksOn.lean : undefined);
});
const standing = () => posed(standingGoals(LEGS, hips, GROUND));
const inAir = (hold: Parameters<typeof airGoals>[2]) => posed(airGoals(LEGS, hips, hold));
// Each bone as long as it is in depth, and as long as its leg has it.
const inDepth = (l: ReturnType<typeof sprawledLimb>) => {
  if (!l.depth) throw new Error('a sprawled leg has depth');
  const { depth } = l;
  return ([['hip', 'knee'], ['knee', 'ankle'], ['ankle', 'foot']] as const).map(([a, b]) => Math.hypot(l[b].x - l[a].x, l[b].y - l[a].y, depth[b] - depth[a]));
};
const lengths = (l: InsectLeg) => [l.femur, l.tibia, l.tarsus].map((n) => expect.closeTo(n, 9));
const name = (l: InsectLeg) => `${l.far ? 'far' : 'near'} ${l.pair}`;
const downAt = (kind: InsectGait, phase: number) => {
  const gait = insectGait(LEGS, kind, 1.6, 0.6);
  const steps = stepsOf(phase * cycleLength(gait.stride, gait.stance), gait);
  return LEGS.filter((_, i) => steps[i].down).map(name).sort();
};

describe('insectGait', () => {
  it('walks the tripod: fore and hind of one side with the other side\'s middle leg', () => {
    expect(downAt('tripod', 0.25)).toEqual(['far fore', 'far hind', 'near mid']);
    expect(downAt('tripod', 0.75)).toEqual(['far mid', 'near fore', 'near hind']);
    // Between, all six are down for a moment, so it never falls.
    expect(downAt('tripod', 0.475)).toHaveLength(6);
  });

  it('keeps at least three feet down at every moment of every gait, four in a tetrapod, five in a wave', () => {
    const least = (kind: InsectGait) => Math.min(...Array.from({ length: 200 }, (_, i) => downAt(kind, i / 200).length));
    expect(least('tripod')).toBe(3);
    expect(least('tetrapod')).toBe(4);
    expect(least('wave')).toBe(5);
  });

  it('lifts diagonal pairs together in a tetrapod', () => {
    const lifted = (phase: number) => LEGS.map(name).filter((n) => !downAt('tetrapod', phase).includes(n)).sort();
    expect(lifted(1 / 6)).toEqual(['far fore', 'near hind']);
    expect(lifted(0.5)).toEqual(['far hind', 'near mid']);
    expect(lifted(5 / 6)).toEqual(['far mid', 'near fore']);
  });

  it('runs a wave up each side from the hind leg', () => {
    const lifted = (phase: number) => LEGS.map(name).filter((n) => !downAt('wave', phase).includes(n));
    expect([1 / 12, 3 / 12, 5 / 12].map(lifted)).toEqual([['near hind'], ['near mid'], ['near fore']]);
  });
});

describe('walkingGoals', () => {
  it('keeps a planted foot still on the ground while the body walks on', () => {
    const gait = insectGait(LEGS, 'tripod', 1.6, 0.6);
    const cycle = cycleLength(gait.stride, gait.stance);
    // The near mid leg is down through the first half of the cycle.
    const near = (walked: number) => posed(walkingGoals(LEGS, hips, walked, GROUND, gait))[2].foot;
    expect(near(0.05 * cycle).x + 0.05 * cycle).toBeCloseTo(near(0.4 * cycle).x + 0.4 * cycle);
    expect(near(0.2 * cycle).y).toBeCloseTo(GROUND, 9);
  });
});

describe('sprawledLimb', () => {
  const bee = { femur: 1.9, tibia: 1.7, tarsus: 2.7, reach: 2, track: 3, lean: 70, curl: 25, knee: KNEE };
  const root = { x: 10, y: 8 };

  it('stands with its knee high and its tarsus lying out, and curls it in as it swings', () => {
    const near = (l: ReturnType<typeof sprawledLimb>, want: readonly number[]) =>
      expect([l.knee.x, l.knee.y, l.ankle.x, l.ankle.y, l.foot.x, l.foot.y, l.paw]).toEqual(want.map((n) => expect.closeTo(n, 8)));
    near(sprawledLimb(bee, root, { x: 12, y: 12 }), [10.717605604, 9.391541282, 10.592631261, 11.076545613, 12, 12, 0]);
    near(sprawledLimb(bee, root, { x: 12, y: 12 }, { down: false, t: 0.375 }), [11.030490049, 8.398488822, 10.94097287, 10.090811691, 12, 12, 25]);
  });

  it('keeps every bone its length in depth, however near or far its claws are put, and reaches those it can', () => {
    for (const claws of [{ x: 12, y: 12 }, { x: 10.1, y: 8.2 }, { x: 30, y: 30 }, { x: 4, y: 9 }, { x: 10.5, y: 4 }]) {
      expect(inDepth(sprawledLimb(bee, root, claws))).toEqual([1.9, 1.7, 2.7].map((n) => expect.closeTo(n, 6)));
    }
    const { foot } = sprawledLimb(bee, root, { x: 7.5, y: 11 });
    expect([foot.x, foot.y]).toEqual([expect.closeTo(7.5, 9), expect.closeTo(11, 9)]);
  });

  it('keeps its knee on one side as the claws pass level with the root', () => {
    const [before, after] = [8 - 0.0001, 8 + 0.0001].map((y) => sprawledLimb(bee, root, { x: 13, y }).knee);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.001);
  });

  it('stands every leg on the ground, each bone its length, its knee out toward its claws', () => {
    standing().forEach((l, i) => {
      expect(inDepth(l)).toEqual(lengths(LEGS[i]));
      expect(l.foot.y).toBeCloseTo(GROUND, 9);
      expect(Math.sign(l.knee.x - l.hip.x)).toBe(Math.sign(LEGS[i].reach));
    });
  });
});

describe('airGoals', () => {
  const lowest = (hold: Parameters<typeof airGoals>[2]) => Math.max(...inAir(hold).map((l) => l.foot.y));
  it('hangs the legs lower hovering than flying, and reaches them down and forward to land', () => {
    const tucked = lowest({ hang: 0, reach: 0, pitch: 0 });
    expect(lowest({ hang: 1, reach: 0, pitch: -40 })).toBeGreaterThan(tucked + 1.5);
    const stretch = (reach: number) => inAir({ hang: 1, reach, pitch: -20 }).reduce((sum, l) => sum + Math.hypot(l.ankle.x - l.hip.x, l.ankle.y - l.hip.y), 0);
    expect(stretch(1)).toBeGreaterThan(stretch(0));
    const fore = (reach: number) => inAir({ hang: 1, reach, pitch: -20 })[0].foot.x;
    expect(fore(1)).toBeGreaterThan(fore(0));
  });

  it('trails the hind legs and keeps the fore legs forward', () => {
    const [fore, , , , hind] = inAir({ hang: 1, reach: 0, pitch: -30 });
    expect(fore.foot.x).toBeGreaterThan(fore.hip.x);
    expect(hind.foot.x).toBeLessThan(hind.hip.x - 1);
    // Drawn up at speed, the hind pair trails nearly straight back.
    const [, , , , trailing] = inAir({ hang: 0, reach: 0, pitch: 0 });
    expect(trailing.foot.x).toBeLessThan(trailing.hip.x - 3.5);
    expect(trailing.foot.y - trailing.hip.y).toBeLessThan(2.5);
  });

  it('keeps every bone its length in the air, whatever the hold', () => {
    for (const hold of [{ hang: 0, reach: 0, pitch: -10 }, { hang: 1, reach: 0, pitch: -40 }, { hang: 0.5, reach: 0.7, pitch: -20 }]) {
      inAir(hold).forEach((l, i) => expect(inDepth(l)).toEqual(lengths(LEGS[i])));
    }
  });
});

describe('legLayers', () => {
  const look: LegLook = { widths: [0.7, 0.6, 0.4], outline: 0.15, ink: '#111', near: ['#444', '#444', '#543'], far: ['#333', '#333', '#432'], claw: 0.6 };
  it('draws each side\'s outlines under all its colour, the far side apart', () => {
    const { far, near } = legLayers(LEGS, standing(), look);
    // Three legs a side, four strokes a leg (three bones and the claws), twice.
    expect(near).toHaveLength(24);
    expect(far).toHaveLength(24);
    const colours = near.map((l) => (l.kind === 'stroke' ? l.colour : ''));
    expect(colours.slice(0, 12).every((c) => c === '#111')).toBe(true);
    expect(colours.slice(12)).not.toContain('#111');
    expect(far.every((l) => l.kind === 'stroke' && l.name === 'far legs')).toBe(true);
  });

  it('hooks the claws down at the end of the tarsus, whichever way it points', () => {
    const [fore, , , , hind] = standing();
    const [, , , foreClaw] = bonesOf(fore, 0.6);
    const [, , , hindClaw] = bonesOf(hind, 0.6);
    expect(foreClaw[2].y).toBeGreaterThan(foreClaw[1].y);
    expect(hindClaw[2].y).toBeGreaterThan(hindClaw[1].y);
    expect(foreClaw[1].x).toBeGreaterThan(fore.foot.x);
    expect(hindClaw[1].x).toBeLessThan(hind.foot.x);
  });
});

describe('podAlong', () => {
  it('lays a shape along a bone, as long and as wide as asked', () => {
    const pod = podAlong({ x: 0, y: 0 }, { x: 0, y: 4 }, 0.5, 2, 1);
    const ys = pod.map((p) => p.y), xs = pod.map((p) => p.x);
    expect(Math.min(...ys)).toBeCloseTo(1);
    expect(Math.max(...ys)).toBeCloseTo(3);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1, 1);
  });
});
