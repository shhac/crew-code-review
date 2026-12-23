import { describe, expect, it } from 'vitest';
import { turnAbout, type Foot, type Frame, type LimbArt } from '../rig';
import { legsOf, NO_BONES, solesOf } from '../test-rig';
import { compose } from './compose';
import { planDiff, planOf } from './plan';
import { limbPieces, MAMMAL, picture, spine, tetrapod, type HingedArtLeg } from './tetrapod';
import type { Piece } from './types';

const FRAME: Frame = { width: 30, height: 20, anchor: { x: 15, y: 18 }, scale: 1.5 };
const TOES: Foot = { src: 'toes.webp', fur: 'toes-fur.webp', width: 2.5, height: 1.2, heel: { x: 0.4, y: 0.5 } };
const GROUND = 18 - (TOES.height - TOES.heel.y);
const BODY = { x: 3, y: 4, width: 20, height: 10 };
const PIVOT = { x: 12, y: 10 };
const art = (over: Partial<LimbArt>): LimbArt => ({ bone: 'bone.webp', boneFur: 'bone-fur.webp', knee: true, foot: TOES, ...over });
const THIGH = { src: 'thigh.webp', fur: 'thigh-fur.webp' };
const leg = (drawn: LimbArt, fore: boolean, far: boolean, x: number, taper = false): HingedArtLeg => ({
  hip: { x, y: 12 }, reach: fore ? 0.4 : -0.5, thigh: 2.4, shin: 2.6, bend: fore ? -1 : 1, fore, far, art: drawn, width: 1.3, haunch: 2.2, taper: taper && !fore,
  walksOn: drawn.knee ? { kind: 'toes', length: 1.2, lean: 20, fold: 60 } : { kind: 'sole', toes: { x: TOES.width - TOES.heel.x, y: 0.7 }, peel: 30 },
  paw: { limits: { min: -90, max: 90 } },
});
// A leg's pieces in the order they are drawn: each bar by the joints it runs
// between, its outlined picture, its thickness and where it is registered.
const laid = (pieces: readonly Piece[]) => pieces.map((p) => {
  if (p.at.kind !== 'bar') return `foot ${Object.keys(p.art).join(' or ')}`;
  const { from, to, thick, anchors } = p.at;
  return [`${from.slice(-1)} to ${to.slice(-1)}`, ...Object.values(p.art).map((a) => a.src), Number(thick.toFixed(9)), ...(anchors ? [anchors.start, anchors.end] : [])].join(' ');
});
// Every way a leg's art is laid along its bones: one piece; a thigh and a
// tapering shank drawn with the thigh's art; registered anchors on the
// thigh and a shank of its own.
const ARTS: Record<string, { art: LimbArt; taper?: boolean; hind: string[]; fore: string[] }> = {
  'one piece': { art: art({ knee: false, overFoot: true }), hind: ['foot drawn', '0 to 3 bone.webp 1.3'], fore: ['foot drawn', '0 to 3 bone.webp 1.3'] },
  tapering: {
    art: art({ thigh: THIGH }), taper: true,
    hind: ['0 to 1 thigh.webp 2.2', '1 to 2 thigh.webp 1.495', '2 to 3 bone.webp 1.3', 'foot drawn'],
    fore: ['0 to 1 thigh.webp 2.2', '1 to 2 bone.webp 1.3', '2 to 3 bone.webp 1.3', 'foot drawn'],
  },
  registered: {
    art: art({ thigh: { ...THIGH, anchors: { start: 0.25, end: 0.88 } }, shank: { src: 'shank.webp', fur: 'shank-fur.webp', anchors: { start: 0.1, end: 0.9 } } }),
    hind: ['0 to 1 thigh.webp 2.2 0.25 0.88', '1 to 2 shank.webp 1.3 0.1 0.9', '2 to 3 bone.webp 1.3', 'foot drawn'],
    fore: ['0 to 1 thigh.webp 2.2 0.25 0.88', '1 to 2 shank.webp 1.3 0.1 0.9', '2 to 3 bone.webp 1.3', 'foot drawn'],
  },
};

describe('a tetrapod from a preset and its measured legs', () => {
  for (const [name, { art: drawn, taper, hind, fore }] of Object.entries(ARTS)) {
    it(`lays ${name} legs along their bones, the far ones behind the body, the near ones' fur over its edge`, () => {
      const legs = [leg(drawn, false, true, 8, taper), leg(drawn, true, true, 17, taper), leg(drawn, false, false, 7, taper), leg(drawn, true, false, 16, taper)];
      const { body } = tetrapod(MAMMAL, {
        frame: FRAME, root: 'body', joints: [{ id: 'body', parent: null, role: spine(2), at: PIVOT, name: 'body' }],
        legs, ground: () => GROUND, order: [picture('body', 'body', 'body.webp', BODY)], guides: () => [],
      });
      const of = (code: string) => laid(body.pieces.filter((p) => p.id.startsWith(code)));
      expect(['L3', 'L1', 'L2', 'L0'].map(of)).toEqual([hind, fore, hind, fore]);
      const pose = compose(body, () => ({ root: turnAbout(0, PIVOT), joints: {}, limbs: {}, show: {}, z: {} }), 0);
      const parts = pose.layers.map((l) => (l.kind === 'piece' ? l.name : l.kind));
      expect(parts.filter((p, i) => p !== parts[i - 1])).toEqual(['far legs', 'far legs, fur', 'near legs', 'body', 'near legs, fur']);
    });
  }

  it('draws a bird\'s leg from the knee, its femur in the body, its toes spread or drawn together', () => {
    const curled = { ...TOES, src: 'curled.webp', fur: 'curled-fur.webp' };
    const pieces = limbPieces(leg(art({ inBody: true, thigh: THIGH, curled }), false, false, 8), 'L2', { outlined: 0, fur: 1 });
    expect(laid(pieces)).toEqual(['1 to 2 thigh.webp 2.2', '2 to 3 bone.webp 1.3', 'foot toes or curled']);
    expect(pieces.at(-1)?.hide).toBe('opacity');
  });

  it('stands an animal on no legs at all, as a hawk that only flies is drawn', () => {
    const flier = tetrapod(MAMMAL, {
      frame: FRAME, root: 'body', joints: [{ id: 'body', parent: null, role: spine(2), at: PIVOT, name: 'body' }],
      legs: [], ground: () => 0, order: [picture('body', 'body', 'body.webp', BODY)], guides: () => [], stands: 'belly line',
    });
    const root = turnAbout(5, PIVOT);
    const pose = compose(flier.body, () => ({ root, joints: {}, limbs: flier.limbs([]), show: {}, z: {} }), 0);
    expect([flier.body.skeleton.limbs, flier.codes, flier.hips({ root, joints: {} }), legsOf(pose), solesOf(pose)]).toEqual([[], [], [], [], []]);
    expect(pose.guides).toEqual([{ name: 'belly line', at: FRAME.anchor }]);
    const group = planOf({ ...FRAME, skeleton: NO_BONES, layers: [{ kind: 'group', turn: root, layers: [{ kind: 'image', name: 'body', src: 'body.webp', ...BODY }] }] });
    expect(planDiff({ ...planOf(pose), guides: [] }, group)).toEqual([]);
  });
});

describe('a one-piece leg on a hidden knee', () => {
  it('holds its piece rigid on the shin, ending at the heel, as long as it shows whatever the leg does', () => {
    const short = (x: number) => ({
      hip: { x, y: 9 }, reach: 0, thigh: 2.3, shin: 2.3, bend: 1, jointLimits: { min: 30, max: 178 }, fore: false, far: false, width: 1.3,
      art: art({ knee: false, overFoot: true, shown: 2 }), walksOn: { kind: 'sole', toes: { x: TOES.width - TOES.heel.x, y: 0.7 }, peel: 30 }, paw: { limits: { min: -90, max: 90 } },
    } as const);
    const legs = [short(8), { ...short(16), fore: true, bend: -1 } as const];
    const { body, limbs } = tetrapod(MAMMAL, { frame: FRAME, root: 'body', joints: [{ id: 'body', parent: null, role: spine(1), at: PIVOT, name: 'body' }], legs, ground: () => GROUND, order: [picture('body', 'body', 'body.webp', BODY)], guides: () => [] });
    const piece = body.pieces.find((p) => p.id === 'L2B1');
    expect(piece?.at).toMatchObject({ kind: 'bar', from: 'L2J1', to: 'L2J3', held: { length: 2 } });
    const corners = (to: { x: number; y: number }) => {
      const pose = compose(body, () => ({ root: turnAbout(0, PIVOT), joints: {}, limbs: limbs([{ kind: 'plant', at: to }, { kind: 'plant', at: { x: 16, y: GROUND } }]), show: {}, z: {} }), 0);
      const drawn = pose.layers.find((l) => l.kind === 'piece' && l.id === 'L2B1');
      if (drawn?.kind !== 'piece') throw new Error('no leg piece');
      const heel = pose.skeleton.joints.find((j) => j.code === 'L2J3')!.at;
      // The middle of its top end, along the piece from its origin at the heel.
      const top = { x: drawn.matrix[0] * drawn.box.x + drawn.matrix[4], y: drawn.matrix[1] * drawn.box.x + drawn.matrix[5] };
      return { width: drawn.box.width, top: Math.hypot(top.x - heel.x, top.y - heel.y) };
    };
    // Stood, and stepped far ahead: never stretched.
    for (const at of [{ x: 8, y: GROUND }, { x: 10.5, y: GROUND - 0.8 }]) {
      expect(corners(at).width).toBeCloseTo(2 + 1.3 / 2, 9);
      expect(corners(at).top).toBeCloseTo(2, 9);
    }
  });
});
