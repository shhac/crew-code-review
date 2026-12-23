import { describe, expect, it } from 'vitest';
import { cycleLength } from '../spidergait';
import { beatsFor, flexion, flightAt, flightLift, flightsOf, gaitPhase, onSoles, restingFeet, roll, stepping, steppingFeet, stepsOf, type Gait, type Landings, type QuadLeg } from './gait';

const GROUND = 20;
// Beats for [fore, hind], or a lone leg stepping on the first.
const WALK: Gait = { stride: 4, lift: 1.5, stance: 0.75, beats: [0, 0.5] };
const fore: QuadLeg = { hip: { x: 14, y: 12 }, reach: 0, thigh: 4, shin: 4.5, bend: 1, far: false, fore: true };
const hind: QuadLeg = { ...fore, hip: { x: 4, y: 12 }, bend: -1, fore: false };
const hipsOf = (specs: readonly QuadLeg[]) => specs.map((s) => s.hip);
const walking = (specs: readonly QuadLeg[], walked: number) => stepping(specs, walked, GROUND, WALK).feet(hipsOf(specs));

describe('stepping', () => {
  it('keeps a planted foot still on the floor while the body walks on', () => {
    const cycle = cycleLength(WALK.stride, WALK.stance);
    const floorX = (walked: number) => walking([fore], walked)[0].x + walked;
    expect(floorX(0.2 * cycle)).toBeCloseTo(floorX(0.5 * cycle));
    expect(walking([fore], 0.4 * cycle)[0].y).toBe(GROUND);
  });

  it('lifts each foot in its own beat', () => {
    const cycle = cycleLength(WALK.stride, WALK.stance);
    const [f, h] = walking([fore, hind], 0.85 * cycle);
    expect(f.y).toBeLessThan(GROUND);
    expect(h.y).toBe(GROUND);
  });

  it('steps from hips the body has moved', () => {
    const moved = [{ x: 20, y: 13 }];
    const steps = stepsOf(0, WALK);
    expect(steppingFeet([fore], moved, steps, GROUND, WALK)[0].x - 20).toBeCloseTo(steppingFeet([fore], hipsOf([fore]), steps, GROUND, WALK)[0].x - 14);
  });

  it('counts the phase in whole stride cycles', () => {
    expect(gaitPhase(cycleLength(WALK.stride, WALK.stance) * 2.5, WALK)).toBeCloseTo(2.5);
  });
});

describe('restingFeet', () => {
  it('stands every foot on the floor at its reach below its hip', () => {
    const specs = [fore, { ...hind, reach: -1 }];
    expect(restingFeet(specs, hipsOf(specs), GROUND)).toEqual([{ x: 14, y: GROUND }, { x: 3, y: GROUND }]);
  });
});

describe('steps', () => {
  const swing = (t: number) => ({ down: false, t });

  it('counts each foot through its time down, then through its swing', () => {
    const cycle = cycleLength(WALK.stride, WALK.stance);
    expect(stepsOf(0.375 * cycle, WALK)[0]).toEqual({ down: true, t: 0.5 });
    expect(stepsOf(0.875 * cycle, WALK)[0].down).toBe(false);
    expect(stepsOf(0.875 * cycle, WALK)[0].t).toBeCloseTo(0.5);
  });

  it('folds a paw most early in the swing, unfolds it, and tips it back just before landing', () => {
    expect(flexion({ down: true, t: 0.5 })).toBe(0);
    expect(flexion(swing(0.375))).toBeCloseTo(1);
    expect(flexion(swing(0.75))).toBeCloseTo(0);
    expect(flexion(swing(0.875))).toBeLessThan(0);
    expect(flexion(swing(1))).toBeCloseTo(0);
  });

  it('keeps a sole flat through most of its time down, peels its heel up to push off, and lands it flat', () => {
    expect(roll()).toBe(0);
    expect(roll({ down: true, t: 0.5 })).toBe(0);
    expect(roll({ down: true, t: 0.8 })).toBeGreaterThan(0);
    expect(roll({ down: true, t: 1 })).toBeCloseTo(1);
    expect(roll(swing(0))).toBeCloseTo(1);
    expect(roll(swing(0.4))).toBeLessThan(1);
    expect(roll(swing(0.9))).toBe(0);
  });
});

describe('bounding', () => {
  // Legs as a rig lists them: far hind, far fore, near hind, near fore.
  const toes = { kind: 'toes', length: 3, lean: 20, fold: 40 } as const;
  const LEGS: QuadLeg[] = [
    { ...hind, far: true, walksOn: toes }, { ...fore, far: true }, { ...hind, walksOn: toes }, { ...fore },
  ];
  // A half-bound: forefeet one after the other, then the hind pair together,
  // then a flight to the next forefoot.
  const HALF_BOUND: Landings = { fore: { near: 0, far: 0.08 }, hind: { near: 0.45, far: 0.45 } };
  const gait = (stance: number, landings = HALF_BOUND): Gait => ({ stride: 6, lift: 2, stance, beats: beatsFor(LEGS, landings) });
  const landsAt = (g: Gait) => stepsOf(0, g).map((_, i) => {
    const cycle = cycleLength(g.stride, g.stance);
    // The first moment in a cycle each foot is down having just been up.
    return Array.from({ length: 1000 }, (_, k) => k / 1000).find((p) => stepsOf(p * cycle, g)[i].down && !stepsOf(((p - 0.001 + 1) % 1) * cycle, g)[i].down);
  });

  it('lands each foot when the landings say', () => {
    const at = landsAt(gait(0.25));
    expect(at[3]).toBeCloseTo(0, 2);
    expect(at[1]).toBeCloseTo(0.08, 2);
    expect(at[0]).toBeCloseTo(0.45, 2);
    expect(at[2]).toBeCloseTo(0.45, 2);
  });

  it('finds the flights, the long one after the hind feet push off', () => {
    const flights = flightsOf(gait(0.25));
    expect(flights).toHaveLength(2);
    const [gathered, extended] = [...flights].sort((a, b) => a.from - b.from);
    expect(gathered.from).toBeCloseTo(0.33);
    expect(gathered.length).toBeCloseTo(0.12);
    expect(extended.from).toBeCloseTo(0.7);
    expect(extended.length).toBeCloseTo(0.3);
    expect(flightAt(0.85, gait(0.25))?.t).toBeCloseTo(0.5);
    expect(flightAt(0.5, gait(0.25))).toBeNull();
  });

  it('has no flight when the feet are down long enough to overlap, as in a slow hop', () => {
    const hop: Landings = { fore: { near: 0, far: 0.1 }, hind: { near: 0.5, far: 0.5 } };
    expect(flightsOf(gait(0.6, hop))).toEqual([]);
    expect(flightLift(0.3, gait(0.6, hop), 3)).toBe(0);
  });

  it('carries the body up through a flight and down again, highest mid-flight', () => {
    const g = gait(0.25);
    expect(flightLift(0.85, g, 3)).toBeCloseTo(3);
    expect(flightLift(0.71, g, 3)).toBeLessThan(0.5);
    expect(flightLift(0.39, g, 3)).toBeCloseTo(1.2);
    expect(flightLift(0.2, g, 3)).toBe(0);
  });

  it('lets a toe walker down onto its whole foot, the bone up from its toes laid flat behind them', () => {
    const leans = (amount: number) => onSoles(LEGS, amount).map((s) => (s.walksOn?.kind === 'toes' ? s.walksOn.lean : null));
    expect(leans(0)).toEqual([20, null, 20, null]);
    expect(leans(0.5)).toEqual([55, null, 55, null]);
    expect(leans(1)).toEqual([90, null, 90, null]);
    // Forelegs on their toes are left on them, unless asked for.
    const toed: QuadLeg = { ...fore, walksOn: toes };
    expect(onSoles([toed], 1)).toEqual([toed]);
    expect(onSoles([toed], 1, () => true)[0].walksOn).toEqual({ ...toes, lean: 90 });
  });
});
