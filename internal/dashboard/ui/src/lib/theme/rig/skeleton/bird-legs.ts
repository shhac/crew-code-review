// What the birds that walk and fly (July's pigeons, August's gulls,
// September's crows) hold their legs by alike: where each foot goes stood,
// stepping and in the air, which toes it shows, and the marks the lab names
// on a leg and a wing. How each bird walks, flies and is drawn is its own.
import type { Point } from '../../pointer';
import { curledIn, type AirLegs, type BirdLeg } from '../bird';
import type { Step } from '../stepping';
import type { FlightPose } from '../wings';
import { BIRD, type Tetrapod } from './tetrapod';
import type { Goal } from './types';
import type { Wing } from './wing';

// Stood on the ledge (or taking off before its feet leave it, or settled
// after touchdown), its toes standing at `feet`: each foot planted under
// where its hip stands at rest, not where the turning body carries it, so a
// foot never slides as the body pitches, crouches or rises over it.
export const standingGoals = (legs: readonly BirdLeg[], feet: number): Goal[] =>
  legs.map((leg) => ({ kind: 'plant', at: { x: leg.hip.x + leg.reach, y: feet } }));

// Walking: each foot where bird.ts's birdStepping has it, kept clear of the
// ground as it swings.
export const steppingGoals = (feet: readonly Point[], steps: readonly Step[], ground: number): Goal[] =>
  feet.map((at, i) => ({ kind: 'plant', at, step: steps[i], ground }));

// Flying: down until its feet leave; then as `air` holds them, stretched
// back as they push off, tucked, or reaching to land.
export const flightGoals = (pose: FlightPose, legs: readonly BirdLeg[], air: AirLegs, feet: number): Goal[] =>
  (pose.airborne ? legs.map(() => ({ kind: 'air', reach: pose.legs, legs: air, carried: true })) : standingGoals(legs, feet));

// Its toes drawn together while a foot swings (bird.ts's curledIn), or
// while a leg in the air is not reaching to land.
export function isCurled(goal: Goal): boolean {
  if (goal.kind === 'air') return goal.reach < 0.6;
  return curledIn(goal.kind === 'plant' ? goal.step : undefined);
}
export const feetShown = (bird: Pick<Tetrapod<BirdLeg>, 'feet'>, goals: readonly Goal[]) => bird.feet((_, i) => (isCurled(goals[i]) ? 'curled' : 'toes'));

// Tucked up in flight, its legs are hidden in the belly feathers, so even
// the near leg's fur goes behind the body.
export const isTucked = (pose: FlightPose): boolean => pose.airborne && Math.abs(pose.legs) < 0.25;

export const legGuides = (legs: readonly BirdLeg[], at: (leg: BirdLeg, joint: number) => string) =>
  legs.flatMap((leg) => [0, 1, 2, 3].map((k) => ({ name: BIRD.legs.hind.joints[k], at: at(leg, k) })));
export const wingGuides = ({ ids }: Pick<Wing, 'ids'>) => [{ name: 'shoulder', at: ids.shoulder }, { name: 'wrist', at: ids.wrist }, { name: 'wingtip', at: ids.tip }];
