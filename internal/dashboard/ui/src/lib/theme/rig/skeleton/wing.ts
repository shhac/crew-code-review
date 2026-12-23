// A bird's wing on the skeleton (July's pigeons and hawk, August's gulls,
// September's crows), as the birds' rigs drew it before: the shoulder a
// joint at the wing's own root, foreshortened across by the sine of its lift
// and swept in the wing's plane; the wrist a joint the hand folds about; the
// wingtip a point the hand carries. A wing is a bird's forelimb (L0 the
// near, L1 the far), its joints authored, posed from its WingPose. Each
// piece, the arm and the hand, is drawn with its upper side and its
// underside, the one facing the eye shown (both, each on its own side of
// level, crossing over as it passes edge-on); folded away into the body's
// own folded wing, neither.
import { clamp01 } from '../../math';
import type { Point } from '../../pointer';
import { foreshortening, wingFaces, type WingArt, type WingPose } from '../wings';
import type { BoneSpec, JointPose, JointSpec, Piece, PoseSpec, Shown, Side } from './types';

// The wing's art, which side it is on, the joint it hangs from and where on
// the bird its shoulder is (in that joint's rest space), the wingtip in the
// wing's own flat drawing, and the draw order its pieces take.
export type WingSpec = { art: WingArt; side: Side; parent: string; root: Point; tip: Point; z: number };

export type Wing = {
  joints: readonly JointSpec[];
  bones: readonly BoneSpec[];
  pieces: readonly Piece[];
  ids: { shoulder: string; wrist: string; tip: string };
  // Its joints held as `pose` and the face shown; not \`shown\`, every piece
  // drawn unseen.
  pose: (pose: WingPose, shown?: boolean) => Pick<PoseSpec, 'joints' | 'show'>;
};

// Where a bird is seen from: straight side on, its two wings would lie one
// behind the other and it would seem to have but one. Seen a little from
// above, the far wing stands this much higher than the near (degrees)
// through the whole beat, the near one lagging at the top of its stroke and
// the far at the bottom, so neither beats further than its stroke; and seen
// a little from ahead, the far is swept this much further forward. Folding
// away, both come back along the body.
const ABOVE = 15;
const AHEAD = 5;
const SPREAD = 120;
const DEEP = 45;
// How a wing held as \`wing\` is seen, on that side.
export function viewed(wing: WingPose, side: Side): WingPose {
  const spread = clamp01(1 - wing.fold / SPREAD);
  const raised = clamp01((wing.lift + DEEP) / (2 * DEEP));
  if (side === 'near') return { ...wing, lift: wing.lift - ABOVE * raised * spread };
  return { ...wing, lift: wing.lift + ABOVE * (1 - raised) * spread, sweep: wing.sweep - AHEAD * spread };
}

export function wingOf({ art, side, parent, root, tip, z }: WingSpec): Wing {
  const code = `L${side === 'far' ? 1 : 0}`;
  const ids = { shoulder: `${code}J0`, wrist: `${code}J1`, tip: `${code}J2` };
  const role = (index: 0 | 1 | 2) => ({ part: 'limb', pair: 0, side, index }) as const;
  const joints: JointSpec[] = [
    { id: ids.shoulder, parent, role: role(0), at: art.shoulder, name: 'shoulder' },
    { id: ids.wrist, parent: ids.shoulder, role: role(1), at: art.wrist, name: 'wrist' },
    { id: ids.tip, parent: ids.wrist, role: role(2), at: tip, name: 'wingtip' },
  ];
  const bones = [{ from: ids.shoulder, to: ids.wrist, name: 'arm (humerus, radius and ulna; no elbow)' }, { from: ids.wrist, to: ids.tip, name: 'hand and primaries' }];
  // The hand under the arm, its cut end hidden beneath the arm's rounded
  // wrist.
  // Each face a picture of the wing to one side of level, its underside
  // raised for the near wing (lowered for the far), drawn there however the
  // shoulder is foreshortened (wings.ts's wingFaces).
  const raised = side === 'far' ? 'upper' : 'under';
  const seen = (face: 'upper' | 'under') => ({ from: ids.shoulder, sign: face === raised ? 1 : -1 } as const);
  const piece = (part: 'hand' | 'arm', to: string): Piece => {
    const { upper, under, outlines, ...box } = art[part];
    const lies = (face: 'upper' | 'under') => (outlines ? { outline: outlines[face] } : {});
    return {
      id: `${code} ${part}`, side, art: { upper: { src: upper, box, seen: seen('upper'), ...lies('upper') }, under: { src: under, box, seen: seen('under'), ...lies('under') } },
      at: { kind: 'joint', to }, draws: [{ id: `${code} ${part}`, z, part: `${art.name} ${part}` }],
    };
  };
  const pieces = [piece('hand', ids.wrist), piece('arm', ids.shoulder)];
  const pose = (held: WingPose, shown = true) => {
    const wing = viewed(held, side);
    const face: Shown = shown ? wingFaces(wing.lift, side === 'far') : false;
    const posed: Record<string, JointPose> = {
      [ids.shoulder]: { angle: -wing.sweep, foreshorten: foreshortening(wing.lift), shift: { x: root.x - art.shoulder.x, y: root.y - art.shoulder.y } },
      [ids.wrist]: { angle: -wing.fold },
    };
    return { joints: posed, show: Object.fromEntries(pieces.map((p) => [p.id, face])) };
  };
  return { joints, bones, pieces, ids, pose };
}
