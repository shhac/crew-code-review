// A spider's legs: the shared stepping (rig/stepping.ts) with its knees
// arched up over the body, and how it gathers them to jump. In the sprite's
// own coordinates (x right, y down, facing right).
import type { Point } from '../pointer';
import { footOf, knees, stepAt, type Leg, type LegSpec } from '../rig/stepping';

// Where the foot is at this point in its cycle.
export const footAt = (spec: LegSpec, phase: number, ground: number, stride: number, lift: number): Point =>
  footOf(spec.hip.x + spec.reach, stepAt(phase, spec.beat), ground, stride, lift);

// Of the two knees, the higher: spider knees arch up over the body.
export function kneeFor(hip: Point, foot: Point, thigh: number, shin: number): Point {
  const [a, b] = knees(hip, foot, thigh, shin);
  return a.y <= b.y ? a : b;
}

// The leg standing at rest, mid-stride with the foot down: the pose to make
// per-leg decisions from that must not change as the leg moves.
export function restingLeg(spec: LegSpec, ground: number): Leg {
  const foot = { x: spec.hip.x + spec.reach, y: ground };
  return { hip: spec.hip, knee: kneeFor(spec.hip, foot, spec.thigh, spec.shin), foot };
}

// A spider gathering itself to jump: hips sink toward the floor while the
// feet stay planted, so the knees fold higher.
export function crouched(specs: LegSpec[], depth: number): LegSpec[] {
  return specs.map((s) => ({ ...s, hip: { x: s.hip.x, y: s.hip.y + depth } }));
}

// Legs drawn in under the body, as in the air mid-jump: each foot moves
// toward a point just below and inside its hip, by `amount` (0 to 1).
export function tucked(legs: Leg[], specs: LegSpec[], amount: number): Leg[] {
  if (amount <= 0) return legs;
  return legs.map((leg, i) => {
    const spec = specs[i];
    const under = { x: leg.hip.x + spec.reach * 0.4, y: leg.hip.y + spec.shin * 0.45 };
    const foot = { x: leg.foot.x + (under.x - leg.foot.x) * amount, y: leg.foot.y + (under.y - leg.foot.y) * amount };
    return { hip: leg.hip, knee: kneeFor(leg.hip, foot, spec.thigh, spec.shin), foot };
  });
}

export function legsAt(specs: LegSpec[], phase: number, ground: number, stride: number, lift: number): Leg[] {
  return specs.map((spec) => {
    const foot = footAt(spec, phase, ground, stride, lift);
    return { hip: spec.hip, knee: kneeFor(spec.hip, foot, spec.thigh, spec.shin), foot };
  });
}
