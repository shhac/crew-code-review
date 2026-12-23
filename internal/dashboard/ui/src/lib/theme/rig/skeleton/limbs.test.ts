import { describe, expect, it } from 'vitest';
import type { Point } from '../../pointer';
import { INTERTARSAL_HINGE, type HungBirdLeg } from '../bird';
import { jointBeside } from '../limb';
import { applied, translate } from './affine';
import { restingPaw } from './hinge';
import { planDiff } from './plan';
import { ownedFrames, ownedPoints, solveLimb, standing } from './limbs';
import type { HingedLeg, LimbSpec, Skeleton } from './types';

const OWNED = { root: 'J0', middle: 'J1', lower: 'J2', end: 'J3' } as const;
const hinged = (leg: HingedLeg, ground = 0): LimbSpec => ({ id: 'leg', pair: 1, side: 'near', joints: OWNED, ground, solve: 'hinged', leg });
const birdLimb = (leg: HungBirdLeg): LimbSpec => ({ id: 'leg', pair: 1, side: 'near', joints: OWNED, ground: 0, solve: 'bird', leg });
const FREE = { min: -120, max: 120 };
const nowhere = (): Point => {
  throw new Error('no handle here');
};

describe('a limb\'s constraint', () => {
  it('reaches for a point carried on an authored joint as if holding its foot there', () => {
    const limb = hinged({ reach: 0, thigh: 2, shin: 2, side: 1, walksOn: { kind: 'toes', length: 1, lean: 20, fold: 60 }, paw: { rest: -20, limits: FREE } });
    const root = { x: 0, y: 0 };
    const step = { down: false, t: 0.4 };
    const reached = solveLimb(limb, root, { kind: 'reach', to: { on: 'skull', at: { x: 3, y: 1 } }, by: { x: 0.5, y: -0.2 }, step }, (h) => (typeof h === 'string' ? nowhere() : h.at));
    expect([reached.foot.x, reached.foot.y]).toEqual([expect.closeTo(3.5, 9), expect.closeTo(0.8, 9)]);
    expect(reached).toEqual(solveLimb(limb, root, { kind: 'plant', at: { x: 3.5, y: 0.8 }, contact: 0, step }, nowhere));
  });

  it('stands on what the goal says it stands on, in place of its own', () => {
    const toes = { kind: 'toes', length: 2, lean: 30, fold: 40 } as const;
    const flat = { ...toes, lean: 90 };
    const leg = { reach: 0, thigh: 2.5, shin: 2.8, side: -1, paw: { rest: 0, limits: FREE } } as const;
    const root = { x: 0, y: 0 };
    const goal = { kind: 'plant', at: { x: 0.5, y: 5 } } as const;
    const sat = solveLimb(hinged({ ...leg, walksOn: toes }), root, { ...goal, walksOn: flat }, nowhere);
    expect(sat).toEqual(solveLimb(hinged({ ...leg, walksOn: flat }), root, goal, nowhere));
    // Its hock down behind its toes.
    expect([sat.ankle.x, sat.ankle.y]).toEqual([expect.closeTo(-1.5, 9), expect.closeTo(5, 9)]);
  });
});

describe('an arm, and a limb posed by angles', () => {
  const limb = (solve: 'arm' | 'angles'): LimbSpec => {
    const member = { id: 'L0', pair: 0, side: 'near', joints: OWNED, ground: 10 } as const;
    if (solve === 'arm') return { ...member, solve, leg: { thigh: 2.5, shin: 2.4, reach: 1 } };
    return { ...member, solve: 'hinged', leg: { thigh: 2.5, shin: 2.4, reach: 1, side: -1, paw: { rest: -30, limits: { min: 0, max: 0 } } } };
  };
  const along = (from: Point, deg: number, length: number): Point => ({ x: from.x + Math.cos((deg * Math.PI) / 180) * length, y: from.y + Math.sin((deg * Math.PI) / 180) * length });

  it('bends an arm\'s elbow to the side it is asked to, as jointBeside does, its fist along the forearm', () => {
    for (const side of [1, -1] as const) {
      const root = { x: 1, y: 2 }, at = { x: 4, y: 3.5 };
      const knee = jointBeside(root, at, 2.5, 2.4, side);
      const arm = solveLimb(limb('arm'), root, { kind: 'plant', at, side }, nowhere);
      expect(arm).toEqual({ hip: root, knee, ankle: at, foot: at, paw: (Math.atan2(at.y - knee.y, at.x - knee.x) * 180) / Math.PI });
    }
  });

  it('swings a limb from its root and bends its lower bone back, its foot kept at its turn from the shin, as the cupid\'s legs are, hanging straight down at rest', () => {
    const root = { x: 1, y: 2 };
    const knee = along(root, 90 - 20, 2.5);
    const posed = solveLimb(limb('angles'), root, { kind: 'angles', swing: 20, bend: 45 }, nowhere);
    expect(planDiff(posed, { hip: root, knee, ankle: along(knee, 90 - (20 - 45), 2.4), foot: along(knee, 90 - (20 - 45), 2.4), paw: 60 - (20 - 45) }, 1e-12)).toEqual([]);
    const rest = standing(limb('angles'), root);
    expect([rest.foot.x, rest.foot.y]).toEqual([expect.closeTo(1, 9), expect.closeTo(2 + 4.9, 9)]);
    expect(() => solveLimb(limb('arm'), root, { kind: 'angles', swing: 20, bend: 45 }, nowhere)).toThrow(/angles/);
  });
});

describe('the joints a limb owns', () => {
  const hip = { x: 4, y: 6 };
  const bones = { reach: 0.5, thigh: 3, shin: 3, side: -1, walksOn: { kind: 'toes', length: 1.5, lean: 15, fold: 70 } } as const;
  const limb: LimbSpec = { ...hinged({ ...bones, paw: { rest: restingPaw(bones, hip, 13), limits: FREE } }, 13), joints: { ...OWNED, tip: 'J4' } };
  const skeleton: Skeleton = { joints: [{ id: 'J4', parent: 'J3', derived: true, at: { x: 6.5, y: 13 }, role: { part: 'limb', pair: 1, side: 'near', index: 4 }, name: 'toe tip' }], bones: [], limbs: [limb] };
  const rest = standing(limb, hip);

  it('stand where the leg stands at rest, its foot down on the ground ahead of its root', () => {
    expect(rest.foot).toEqual({ x: 4.5, y: 13 });
    const lean = (15 * Math.PI) / 180;
    expect([rest.ankle.x, rest.ankle.y, rest.paw]).toEqual([expect.closeTo(4.5 - 1.5 * Math.sin(lean), 9), expect.closeTo(13 - 1.5 * Math.cos(lean), 9), 0]);
    expect([Math.hypot(rest.knee.x - 4, rest.knee.y - 6), Math.hypot(rest.ankle.x - rest.knee.x, rest.ankle.y - rest.knee.y)]).toEqual([expect.closeTo(3, 9), expect.closeTo(3, 9)]);
  });

  it('turn with their bones from where they stand at rest, the foot and its toes with the paw', () => {
    const now = solveLimb(limb, { x: 5, y: 6.5 }, { kind: 'plant', at: { x: 6, y: 12.5 }, step: { down: false, t: 0.3 } }, nowhere);
    const frames = ownedFrames(skeleton, limb, rest, now);
    const points = ownedPoints(skeleton, limb, rest, now);
    const near = (a: Point | undefined, b: Point) => expect([a?.x, a?.y]).toEqual([expect.closeTo(b.x, 9), expect.closeTo(b.y, 9)]);
    // Each frame carries its joint, and the bone below it, from rest to now.
    near(applied(frames.get('J1') ?? translate(NaN, NaN), rest.knee), now.knee);
    near(applied(frames.get('J1') ?? translate(NaN, NaN), rest.ankle), now.ankle);
    near(applied(frames.get('J2') ?? translate(NaN, NaN), rest.foot), now.foot);
    near(applied(frames.get('J3') ?? translate(NaN, NaN), rest.foot), now.foot);
    expect(now.paw).not.toBe(0);
    near(points.get('J4'), applied(frames.get('J4') ?? translate(NaN, NaN), { x: 6.5, y: 13 }));
  });
});

describe('a bird\'s legs carried in the air', () => {
  const spec: HungBirdLeg = {
    reach: 0, thigh: 2, shin: 1.5, bend: 1, paw: INTERTARSAL_HINGE,
    walksOn: { kind: 'toes', length: 1.3, lean: 6, fold: 45 }, toes: { x: 2, y: 1 }, peel: 25,
    art: { bone: 'b', boneFur: 'b', knee: true, inBody: true, foot: { src: 'f', fur: 'f', width: 2, height: 1, heel: { x: 0.5, y: 0.5 } } }, width: 0.5, haunch: 1,
  };
  const root = { x: 1, y: 2 };
  const turned = (p: Point, by: number) => {
    const a = (by * Math.PI) / 180;
    return { x: root.x + (p.x - root.x) * Math.cos(a) - (p.y - root.y) * Math.sin(a), y: root.y + (p.x - root.x) * Math.sin(a) + (p.y - root.y) * Math.cos(a) };
  };

  it('tucked up, turn with the body as it holds them; trailing or reaching, meet the ground as it lies', () => {
    const page = (reach: number) => solveLimb(birdLimb(spec), root, { kind: 'air', reach }, nowhere, -20);
    const carried = (reach: number) => solveLimb(birdLimb(spec), root, { kind: 'air', reach, carried: true }, nowhere, -20);
    const tucked = page(0);
    expect(planDiff(carried(0), { ...tucked, knee: turned(tucked.knee, -20), ankle: turned(tucked.ankle, -20), foot: turned(tucked.foot, -20), paw: tucked.paw - 20 }, 1e-9)).toEqual([]);
    expect(planDiff(carried(1), page(1), 1e-9)).toEqual([]);
    expect(planDiff(carried(-1), page(-1), 1e-9)).toEqual([]);
    expect(planDiff(carried(0.5), page(0.5), 1e-9)).not.toEqual([]);
  });
});

