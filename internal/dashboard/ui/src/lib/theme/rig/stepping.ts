// How walking legs move: the spider's (halloween/spider-legs.ts), and every
// rig's (gait.ts). Pure geometry, in the drawing's own coordinates (x right,
// y down, facing right), so it can be tested without a page and drawn at any
// scale.
//
// Each foot spends most of its cycle planted while the body moves over it,
// then lifts and swings forward to its next hold. The cycle is driven by
// distance walked, not by time: a planted foot stays exactly where it was put
// on the floor, however fast or slow the animal is going, and one that stops
// stops mid-step instead of treading air.

import { clamp, fract } from '../math';
import type { Point } from '../pointer';

export type LegSpec = {
  hip: Point;
  // Where the foot rests, relative to the hip, mid-stride.
  reach: number;
  thigh: number;
  shin: number;
  // When in the cycle the leg steps, 0 to 1: a spider's alternate legs share
  // a beat, so it always stands on half its feet.
  beat: number;
};
export type Leg = { hip: Point; knee: Point; foot: Point };

// The share of each cycle a foot spends planted.
const STANCE = 0.65;

// Ground covered per full cycle when each foot sweeps `stride` while planted.
export const cycleLength = (stride: number, stance = STANCE) => stride / stance;

// Where a foot is in its step: down, 0 setting down to 1 lifting off, or
// swinging, 0 lifting off to 1 landing. Everything a step moves (where the
// foot is, how a paw folds or a sole rolls) reads this one reckoning, so
// they can never fall out of step with each other.
export type Step = { down: boolean; t: number };
export function stepAt(phase: number, beat: number, stance = STANCE): Step {
  const p = fract(phase + beat);
  return p < stance ? { down: true, t: p / stance } : { down: false, t: (p - stance) / (1 - stance) };
}

// Where a foot resting at `rest` is in its step: planted and sliding back
// under the body, or lifted and swinging forward over a low arc.
export function footOf(rest: number, step: Step, ground: number, stride: number, lift: number): Point {
  if (step.down) return { x: rest + stride * (0.5 - step.t), y: ground };
  return { x: rest + stride * (step.t - 0.5), y: ground - Math.sin(Math.PI * step.t) * lift };
}

// The two knees that join a thigh at the hip to a shin at the foot. A foot
// out of reach straightens the leg toward it rather than tearing it off.
export function knees(hip: Point, foot: Point, thigh: number, shin: number): [Point, Point] {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  // Clamped both ways: a foot out of reach straightens the leg, and a foot
  // pulled in onto its own hip (as a tuck can) still leaves a solvable fold.
  const d = clamp(Math.hypot(dx, dy), Math.abs(thigh - shin) + 1e-3, thigh + shin - 1e-6);
  const toFoot = Math.atan2(dy, dx);
  const bend = Math.acos(clamp((thigh * thigh + d * d - shin * shin) / (2 * thigh * d), -1, 1));
  const at = (a: number) => ({ x: hip.x + thigh * Math.cos(a), y: hip.y + thigh * Math.sin(a) });
  return [at(toFoot - bend), at(toFoot + bend)];
}
