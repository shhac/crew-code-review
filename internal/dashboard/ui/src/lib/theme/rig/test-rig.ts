// Queries over a rig's drawing, shared by the animals' rig tests.
import type { Point } from '../pointer';
import { artCorners, turned, type Layer, type RigPose } from './rig';
import { applied } from './skeleton/affine';
import type { PosedSkeleton } from './skeleton/types';

// What a drawing made up by hand, with no bones in it, has for its skeleton.
export const NO_BONES: PosedSkeleton = { joints: [], bones: [], limbs: [] };

export const flatLayers = (layers: readonly Layer[]): Layer[] => layers.flatMap((l) => (l.kind === 'group' || l.kind === 'frame' ? [l, ...flatLayers(l.layers)] : [l]));
// Each limb as posed, in the order its skeleton lists them.
export const legsOf = (pose: RigPose) => pose.skeleton.limbs.map((l) => l.limb);
export const lidsOf = (pose: RigPose) => flatLayers(pose.layers).filter((l) => l.kind === 'lid');
// Every picture drawn besides the legs' (a piece's in each of its draws
// and variants).
export const imagesOf = (pose: RigPose) => flatLayers(pose.layers).flatMap((l) => (l.kind === 'image' || (l.kind === 'piece' && !l.leg) ? [l.src] : []));

// The first moment in the first four seconds the eye is shut, if any.
export const firstShut = (poseAt: (now: number) => RigPose) => Array.from({ length: 4000 }, (_, t) => t).find((t) => lidsOf(poseAt(t)).length > 0);

const corners = (x0: number, y0: number, x1: number, y1: number): Point[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }];

// How low each foot reaches, in the order legsOf lists the legs.
export const solesOf = (pose: RigPose) => pose.skeleton.limbs.map((l) => l.sole);

export const guideAt = (pose: RigPose, name: string) => pose.guides?.find((g) => g.name === name)?.at;

// The points a layer's drawing reaches, in its own group's coordinates: a
// picture's art, by its outline where it has one.
function reach(l: Exclude<Layer, { kind: 'group' | 'frame' }>): Point[] {
  switch (l.kind) {
    case 'image': return artCorners(l, l.outline);
    case 'piece': return artCorners(l.box, l.outline).map((p) => applied(l.matrix, p));
    case 'lid': return corners(l.at.x - l.r, l.at.y - l.r, l.at.x + l.r, l.at.y + l.r);
    case 'stroke': return [...l.points];
  }
}

// A point in a foreshortened group, scaled across about its pivot.
const slanted = (l: Extract<Layer, { kind: 'group' }>, p: Point): Point =>
  (l.foreshorten === undefined ? p : { x: p.x, y: l.turn.pivot.y + (p.y - l.turn.pivot.y) * l.foreshorten });

// The box a pose's drawing covers, in drawing units, through the groups'
// turns and foreshortening (a group's squash is ignored; it is a breath,
// under a pixel), and through each piece's matrix, leaving out pictures
// drawn unseen.
export function rigBounds(pose: RigPose): { left: number; right: number; top: number; bottom: number } {
  const points = (layers: readonly Layer[], place: (p: Point) => Point): Point[] =>
    layers.flatMap((l) => {
      if (l.kind === 'group') return points(l.layers, (p) => place(turned(l.turn, slanted(l, p))));
      if (l.kind === 'frame') return points(l.layers, (p) => place(applied(l.matrix, p)));
      if ((l.kind === 'image' || l.kind === 'piece') && l.hidden) return [];
      if (l.kind === 'piece' && l.opacity === 0) return [];
      // A stroke's round ends reach half its width past each point every
      // way however it is turned: its points placed, then that far round.
      if (l.kind === 'stroke') return l.points.map(place).flatMap((p) => corners(p.x - l.width / 2, p.y - l.width / 2, p.x + l.width / 2, p.y + l.width / 2));
      return reach(l).map(place);
    });
  const all = points(pose.layers, (p) => p);
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

// How far a pose's drawing reaches from where it stands, in page pixels:
// what a footprint, on the page, must hold.
export function pageReach(pose: RigPose): { left: number; right: number; top: number } {
  const b = rigBounds(pose);
  return { left: (pose.anchor.x - b.left) * pose.scale, right: (b.right - pose.anchor.x) * pose.scale, top: (pose.anchor.y - b.top) * pose.scale };
}
