import { describe, expect, it } from 'vitest';
import { INTERTARSAL_HINGE, type BirdLeg } from '../bird';
import type { FlightPose } from '../wings';
import { flightGoals, isCurled, isTucked, legGuides, standingGoals, steppingGoals, wingGuides } from './bird-legs';

const PICTURE = { src: '', fur: '', width: 3, height: 2, heel: { x: 1, y: 1 } };
const LEG = {
  art: { bone: '', boneFur: '', foot: PICTURE, knee: true }, width: 1, thigh: 2, shin: 4, bend: 1, fore: false,
  walksOn: { kind: 'toes', length: 3, lean: 10, fold: -40 }, toes: { x: 2, y: 1 }, peel: 20, paw: INTERTARSAL_HINGE,
} as const;
const LEGS: BirdLeg[] = [{ ...LEG, hip: { x: 10, y: 5 }, reach: -2, far: true }, { ...LEG, hip: { x: 11, y: 6 }, reach: 1.5, far: false }];
const AIR = { tucked: { ankle: { x: 0, y: 0.6 }, lean: 100 }, trailing: { ankle: { x: -0.5, y: 0.8 }, lean: -40 }, reaching: { ankle: { x: 0.3, y: 0.8 }, lean: 40 } };
const flight = (over: Partial<FlightPose>): FlightPose => ({ wings: { lift: 0, sweep: 0, fold: 0 }, pitch: 0, legs: 0, tail: 0, airborne: true, ...over });
const STOOD = [{ kind: 'plant', at: { x: 8, y: 20 } }, { kind: 'plant', at: { x: 12.5, y: 20 } }];

describe("a bird's legs", () => {
  it('stand each foot under where its hip rests', () => {
    expect(standingGoals(LEGS, 20)).toEqual(STOOD);
  });

  it('step each foot in its own time, clear of the ground', () => {
    const steps = [{ down: true, t: 0.2 }, { down: false, t: 0.5 }];
    expect(steppingGoals([{ x: 1, y: 2 }, { x: 3, y: 4 }], steps, 21)).toEqual([
      { kind: 'plant', at: { x: 1, y: 2 }, step: steps[0], ground: 21 }, { kind: 'plant', at: { x: 3, y: 4 }, step: steps[1], ground: 21 },
    ]);
  });

  it('stay planted through a take-off until the feet leave', () => {
    expect(flightGoals(flight({ airborne: false, legs: -1 }), LEGS, AIR, 20)).toEqual(STOOD);
    const air = { kind: 'air', reach: -1, legs: AIR, carried: true };
    expect(flightGoals(flight({ legs: -1 }), LEGS, AIR, 20)).toEqual([air, air]);
  });

  it('draw the toes together swinging, and in the air until they reach to land', () => {
    const planted = (step?: { down: boolean; t: number }) => isCurled({ kind: 'plant', at: { x: 0, y: 0 }, step });
    expect([planted(), planted({ down: true, t: 0.5 }), planted({ down: false, t: 0.5 }), planted({ down: false, t: 0.9 })]).toEqual([false, false, true, false]);
    expect([-1, 0, 0.59, 0.6, 1].map((reach) => isCurled({ kind: 'air', reach }))).toEqual([true, true, true, false, false]);
  });

  it('are tucked into the belly only off the ground and drawn up', () => {
    expect([flight({}), flight({ legs: -0.24 }), flight({ legs: 0.25 }), flight({ airborne: false })].map(isTucked)).toEqual([true, true, false, false]);
  });

  it('are marked hip to toes, a wing shoulder to wingtip', () => {
    expect(legGuides(LEGS.slice(1), (leg, k) => `${leg.far ? 'far' : 'near'} ${k}`)).toEqual([
      { name: 'hip', at: 'near 0' }, { name: 'knee', at: 'near 1' }, { name: 'intertarsal joint (ankle)', at: 'near 2' }, { name: 'toes (metatarsophalangeal joint)', at: 'near 3' },
    ]);
    expect(wingGuides({ ids: { shoulder: 'a', wrist: 'b', tip: 'c' } })).toEqual([{ name: 'shoulder', at: 'a' }, { name: 'wrist', at: 'b' }, { name: 'wingtip', at: 'c' }]);
  });
});
