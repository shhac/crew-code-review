import type { Point } from '../pointer';
import { rotate } from '../spidergait';
import type { QuadLeg } from './gait';
import type { Affine } from './skeleton/affine';
import type { PosedSkeleton } from './skeleton/types';

// An animal drawn from parts: generated images for the body, head and tail,
// and for the pieces of legs posed in code, with eyelids drawn in code. Each animal turns its state into a RigPose with a pure function,
// and Rig.svelte draws it. Coordinates are the drawing's own (drawing units),
// facing right, with `anchor` the point standing on the ledge; `scale` is
// page pixels per drawing unit, one for every pose of an animal, so it is
// the same size whatever it does.

// Turned by angle degrees about pivot, then moved by (dx, dy).
export type Turn = { angle: number; pivot: Point; dx: number; dy: number };
export type Fur = { fill: string; outline: string };
// Where a picture's art lies in its box, as the theme's export wrote it
// (its outlines.ts, from design-docs/art.py's outline): a polygon holding
// every opaque pixel, its corners as fractions of the box, "x,y x,y ...".
// What the footprint checks measure, rather than the box, whose corners
// (round a rounded piece, under a chin) can be see-through.
export type Outline = string;
// A foot (a paw, toes, a little hand), standing flat, toes forward; `heel`
// is where the leg's end meets it, in its own box.
export type Foot = { src: string; fur: string; width: number; height: number; heel: Point; outline?: Outline };
// Joint centres within a horizontal limb picture, as fractions of its
// width. Its rounded cap can surround the joint instead of starting at it.
type BoneAnchors = { start: number; end: number };

// Each outline's corners, read once.
const corners = new Map<Outline, readonly Point[]>();
const cornersOf = (outline: Outline): readonly Point[] => {
  const had = corners.get(outline);
  if (had) return had;
  const read = outline.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });
  corners.set(outline, read);
  return read;
};
// The points a picture's art reaches in the box it is drawn in: its
// outline's corners, or, with none, the box's.
export function artCorners(box: { x: number; y: number; width: number; height: number }, outline?: Outline): Point[] {
  const at = outline ? cornersOf(outline) : [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
  return at.map((p) => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height }));
}
// A limb's art: a bone piece (straight, lying along x, rounded at both
// ends) laid along each bone, and the foot standing at its end. Each comes
// twice: as drawn, and as fur alone with the outline taken out, which is
// drawn over the outlined pieces so the outlines only show round the limb's
// silhouette, not where its pieces meet. Limbs too short to show a knee are
// one bone, hip to foot.
export type LimbArt = {
  bone: string;
  boneFur: string;
  // The upper bone's own piece (thick at the hip, tapering to the knee), if
  // the limb has one; drawn as thick as each leg's haunch.
  thigh?: { src: string; fur: string; anchors?: BoneAnchors; outline?: Outline };
  // The middle bone's own piece (a shank from the knee to the hock, a
  // forearm from the elbow to the wrist), if the limb has one; otherwise a
  // tapering shank is drawn with the thigh's piece, and any other with the
  // bone piece.
  shank?: { src: string; fur: string; anchors?: BoneAnchors; outline?: Outline };
  foot: Foot;
  // The bone piece's outline.
  boneOutline?: Outline;
  // How thick the bone piece is drawn where it is not the leg's width: a
  // long foot slimmer than the shank above it.
  boneThick?: number;
  knee: boolean;
  // A leg too short to show a knee but bent at one hidden in the body (on a
  // skeleton): its one piece drawn this long from the heel up, held rigid
  // on the shin as the leg stands at rest, so it never stretches.
  shown?: number;
  // A leg whose upper bone is longer than its piece (on a skeleton, its top
  // hidden in the body): that piece (a haunch, a bird's drumstick) drawn
  // this long up from the bone's lower joint, held rigid along it, so it
  // never stretches over the hidden rest; and the middle bone's (a shank)
  // drawn this long up from the hock, its top hidden in the haunch.
  upperShown?: number;
  middleShown?: number;
  // A sole walker's leg is drawn over its foot, its rounded end the heel,
  // hiding the foot's back; otherwise the foot is drawn over the leg's end.
  overFoot?: boolean;
  // A bird's leg: its thigh (the femur) runs from the hip to the knee inside
  // the body and is never drawn, so its pieces start at the knee: the
  // drumstick (the tibiotarsus) with `thigh`'s piece, as thick as the
  // haunch and feathered where it leaves the belly, then the bare tarsus
  // (the tarsometatarsus) with the bone piece, then the toes.
  inBody?: boolean;
  // The foot drawn in place of `foot` while the limb is curled (a bird's
  // toes drawn together as it swings). Both are always drawn, the one not in
  // use unseen, so a step never swaps a picture.
  curled?: Foot;
};
// A leg as an animal is put together: where it is and how it steps
// (gait.ts), the art it is drawn with, and how thick its pieces are.
export type ArtLeg = QuadLeg & { art: LimbArt; width: number };

export type Layer =
  | { kind: 'lid'; at: Point; r: number; fur: Fur }
  // `hidden`: drawn but unseen, so showing it again never reloads it (a
  // wing's upper side and its underside, turned in turn). `far`: on the
  // far side, seen past the body, a shade darker.
  | { kind: 'image'; name: string; src: string; x: number; y: number; width: number; height: number; far?: boolean; hidden?: boolean; outline?: Outline }
  // A line drawn in code through points (a bow's stave, its string), or
  // with `fill` a closed shape (an arrow's heart).
  | { kind: 'stroke'; name: string; points: readonly Point[]; width: number; colour: string; fill?: string }
  // `opacity`: drawn see-through as one, as a wing's blur is.
  // `foreshorten`: also scaled across by this about the pivot, as a part
  // turning out of the page's plane is seen at a slant (a wing beating about
  // the body's long axis); negative flips it over. Unlike a breath's
  // `scaleY`, the drawing's bounds count it.
  | { kind: 'group'; turn: Turn; scaleY?: number; opacity?: number; foreshorten?: number; layers: readonly Layer[] }
  // A part hung from a skeleton (skeleton/compose.ts): its picture in its
  // box, placed by one matrix, stretched to the box where `aspect` is
  // 'none'. `id` names its paint slot, which keeps its place in the drawing
  // from frame to frame.
  // `leg`: one of a limb's pieces, which tests and the lab find by it.
  | { kind: 'piece'; id: string; name: string; src: string; box: { x: number; y: number; width: number; height: number }; aspect: 'none' | 'default'; matrix: Affine; far?: boolean; hidden?: boolean; opacity?: number; leg?: boolean; outline?: Outline }
  // Parts drawn in code (an eyelid, a stroke) hung on a skeleton's joint,
  // in its frame: in rest space, as they would be drawn in its group.
  | { kind: 'frame'; id: string; matrix: Affine; layers: readonly Layer[] };

// Guides: where its joints are, for the lab and the debug overlay to mark.
export type Guide = { name: string; at: Point };
// `skeleton`: where its joints are now.
export type RigPose = { width: number; height: number; anchor: Point; scale: number; layers: readonly Layer[]; guides?: readonly Guide[]; skeleton: PosedSkeleton };
// A rig's box, the point in it standing on the ledge, and its page scale.
export type Frame = Pick<RigPose, 'width' | 'height' | 'anchor' | 'scale'>;

export const turnAbout = (angle: number, pivot: Point, dx = 0, dy = 0): Turn => ({ angle, pivot, dx, dy });

// Where a point drawn inside a turned group ends up: needed for the hips,
// since the legs are drawn outside the body's group to keep feet planted.
export function turned(turn: Turn, p: Point): Point {
  const at = rotate(p, turn.pivot, turn.angle);
  return { x: at.x + turn.dx, y: at.y + turn.dy };
}

export const transformOf = (turn: Turn, scaleY = 1) => {
  const { x, y } = turn.pivot;
  const squash = scaleY === 1 ? '' : ` translate(${x} ${y}) scale(1 ${scaleY}) translate(${-x} ${-y})`;
  return `translate(${turn.dx} ${turn.dy}) rotate(${turn.angle} ${x} ${y})${squash}`;
};

// A piece of leg art laid along a bone: centred on it and running half its
// thickness past each end, so the rounded ends overlap at the joints; or,
// from the joint exactly (flush), as fur laid over a body's edge from a hip
// just inside it, which must not spread up over the body. Registered art
// instead puts its internal joint centres on the two ends of the bone;
// outline and fur share the same rectangle, including the rounded cap. The
// box is in the bone's own frame, its start the origin, lying along x.
export function bone(from: Point, to: Point, thick: number, flush = false, anchors?: BoneAnchors) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (anchors) {
    const width = length / (anchors.end - anchors.start);
    return { x: -anchors.start * width, y: -thick / 2, width, height: thick };
  }
  const start = flush ? 0 : thick / 2;
  return { x: -start, y: -thick / 2, width: length + start + thick / 2, height: thick };
}

// An eyelid over the eye at `at`, while the eye is shut.
export const lidLayers = (shut: boolean, at: Point, r: number, fur: Fur): Layer[] => (shut ? [{ kind: 'lid', at, r, fur }] : []);

// What a layer is called in the lab: an image or a stroke by its part, the
// rest by what they draw.
export function layerName(layer: Exclude<Layer, { kind: 'group' | 'frame' }>): string {
  switch (layer.kind) {
    case 'image': case 'piece': return layer.name;
    case 'lid': return 'eyelid';
    case 'stroke': return layer.name;
  }
}
