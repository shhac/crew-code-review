import { clamp, mix, mixPoint, rad } from '../math';
import type { Point } from '../pointer';
import { flexion, restingFeet, stepping, type Gait, type Limb, type Step, type Toes } from './gait';
import { jointBeside } from './limb';
import type { Layer } from './rig';
import type { Goal } from './skeleton/types';

// An insect's six legs, drawn in code. All six come from the thorax, a pair
// on each of its segments: fore, mid and hind. Each runs from its socket
// (the thorax-coxa joint, where the leg swings forward and back) down the
// coxa to the trochanter (too small to show apart from the femur's root),
// femur, the knee, tibia, the tibiotarsal joint, then the tarsus out to the
// claws. At page size a leg is a pixel thick or less, so it is drawn as
// strokes rather than leg art, which would blur away: crisp, any colour.
//
// The stepping is the spider's and the quadrupeds' (spidergait.ts through
// gait.ts): driven by distance walked, so a planted foot never slides.

type Pair = 'fore' | 'mid' | 'hind';
export type InsectLeg = {
  pair: Pair;
  // The far side's leg, seen past the body, drawn behind it and darker.
  far: boolean;
  // The coxa's socket on the thorax's underside, in the drawing's own
  // coordinates (facing right, y down).
  hip: Point;
  coxa: number;
  femur: number;
  tibia: number;
  tarsus: number;
  // How far ahead of the hip (behind, negative) the claws stand.
  reach: number;
  // How far the tarsus lies from straight down at rest, degrees, out from
  // the body in the leg's own plane; and how far it curls back as the leg
  // swings.
  lean: number;
  curl: number;
  // How far out to the side its claws stand from its root, sprawled as an
  // insect's leg is (sprawledLimb).
  track: number;
};

// A leg sprawled out to the side, as an insect stands: its claws `track`
// out from its root across the view as well as where they are seen. It is
// solved in its own upright plane through its root and claws, the tarsus
// leaning out from the body and curling as it swings, its knee riding high,
// then seen from the side: along that plane foreshortened by how far the
// leg turns across the view, so a foot near under its root shows a leg
// standing out toward the viewer, never one folded up. Each bone keeps its
// length in depth.
export type SprawledLeg = { femur: number; tibia: number; tarsus: number; reach: number; track: number; lean: number; curl: number; knee: { min: number; max: number } };
const ROOT = { x: 0, y: 0 };
// In its plane the knee rides high, above the line from root to ankle.
const KNEE_UP = -1;
export function sprawledLimb(leg: SprawledLeg, root: Point, claws: Point, step?: Step, lean = leg.lean): Limb {
  const along = claws.x - root.x;
  const out = Math.hypot(along, leg.track);
  const fold = leg.curl * flexion(step);
  const flat = inPlane(leg, { x: out, y: claws.y - root.y }, Math.abs(lean) - fold);
  const seen = (p: Point): Point => ({ x: root.x + (p.x * along) / out, y: root.y + p.y });
  const depth = (p: Point) => (p.x * leg.track) / out;
  return { hip: root, knee: seen(flat.knee), ankle: seen(flat.ankle), foot: seen(flat.foot), paw: fold, depth: { hip: 0, knee: depth(flat.knee), ankle: depth(flat.ankle), foot: depth(flat.foot) } };
}

// The leg solved in its own plane from its root to its claws, the tarsus
// `lean` degrees from straight down. Claws put where the leg can reach stay
// there: the tarsus gives up its lean instead of the tibia stretching. Only
// ones out of reach move, to the nearest place it can put them.
function inPlane(leg: SprawledLeg, claws: Point, lean: number): Pick<Limb, 'knee' | 'ankle' | 'foot'> {
  const spanAt = (angle: number) => Math.sqrt(leg.femur ** 2 + leg.tibia ** 2 - 2 * leg.femur * leg.tibia * Math.cos(rad(angle)));
  const upperMin = spanAt(leg.knee.min);
  const upperMax = spanAt(leg.knee.max);
  const minimum = Math.max(0, upperMin - leg.tarsus, leg.tarsus - upperMax) + 1e-4;
  const maximum = upperMax + leg.tarsus - 1e-4;
  const reach = clamp(Math.hypot(claws.x, claws.y), minimum, maximum);
  const direction = Math.atan2(claws.x, claws.y);
  const foot = { x: reach * Math.sin(direction), y: reach * Math.cos(direction) };
  const desired = rad(lean);
  const opening = (length: number) => Math.acos(clamp((reach * reach + leg.tarsus * leg.tarsus - length * length) / (2 * reach * leg.tarsus), -1, 1));
  const delta = Math.atan2(Math.sin(desired - direction), Math.cos(desired - direction));
  // Always on the one side of the line from root to claws: taking whichever
  // side is nearer each frame could flip the ankle across it.
  const angle = direction + clamp(delta, opening(upperMin), opening(upperMax));
  const ankle = { x: foot.x - leg.tarsus * Math.sin(angle), y: foot.y - leg.tarsus * Math.cos(angle) };
  return { knee: jointBeside(ROOT, ankle, leg.femur, leg.tibia, KNEE_UP), ankle, foot };
}

// Insects walk with their legs in two alternating tripods (the fore and hind
// legs of one side with the middle leg of the other, three feet always down)
// at speed; slower, a tetrapod, diagonal pairs stepping in turn with four
// feet down; slowest, a wave running from the hind leg forward up each side,
// one leg off at a time (Wilson 1966; Drosophila across speeds, J. Exp.
// Biol. 2018).
export type InsectGait = 'tripod' | 'tetrapod' | 'wave';

// Each gait's share of the cycle a foot is down, and when in the cycle (0
// to 1) each leg lifts off, by its side and pair.
const GAITS: Record<InsectGait, { stance: number; lifts: Record<'near' | 'far', Record<Pair, number>> }> = {
  tripod: { stance: 0.55, lifts: { near: { fore: 0, mid: 0.5, hind: 0 }, far: { fore: 0.5, mid: 0, hind: 0.5 } } },
  tetrapod: { stance: 2 / 3, lifts: { near: { hind: 0, mid: 1 / 3, fore: 2 / 3 }, far: { hind: 1 / 3, mid: 2 / 3, fore: 0 } } },
  wave: { stance: 5 / 6, lifts: { near: { hind: 0, mid: 1 / 6, fore: 2 / 6 }, far: { hind: 3 / 6, mid: 4 / 6, fore: 5 / 6 } } },
};

const fract = (n: number) => n - Math.floor(n);

// How far each foot moves while down when the body goes `cycle` in each
// whole cycle of the gait.
export const strideFor = (kind: InsectGait, cycle: number) => GAITS[kind].stance * cycle;

// The gait for these legs, in their order: how far each foot moves while
// down (stride) and how high it lifts. A leg lifting off at `t` in the cycle
// has the beat stepAt reads as stance - t.
export function insectGait(legs: readonly InsectLeg[], kind: InsectGait, stride: number, lift: number): Gait {
  const { stance, lifts } = GAITS[kind];
  const beats = legs.map((leg) => fract(stance - lifts[leg.far ? 'far' : 'near'][leg.pair]));
  return { stride, lift, stance, beats };
}

// Where each foot goes walking this far, and where it is in its step: the
// goals a skeleton's legs are posed toward.
export function walkingGoals(legs: readonly InsectLeg[], hips: readonly Point[], walked: number, ground: number, gait: Gait): Goal[] {
  const { feet, steps } = stepping(legs, walked, ground, gait);
  return feet(hips).map((at, i) => ({ kind: 'plant', at, step: steps[i] }));
}

// Stood still, every foot down at its reach.
export const standingGoals = (legs: readonly InsectLeg[], hips: readonly Point[], ground: number): Goal[] =>
  restingFeet(legs, hips, ground).map((at) => ({ kind: 'plant', at }));

// How the legs are held off the ground: `hang` from drawn up under the body
// (0, flying fast; the hind pair trailing straight back) to hanging below it
// (1, hovering; the fore legs forward, the hind pair trailing down), and
// `reach` toward stretched down and forward to meet a surface (1), as a
// bee's are in the last 60 to 70ms before it lands (from photographs and
// the landing studies; no measured posture turned up). `pitch` is the
// body's turn (degrees): legs drawn up turn with it, hanging and reaching
// ones only partly, as they hang.
type AirHold = { hang: number; reach: number; pitch: number };

// Each hold, per pair: where the tibia's end (the ankle) is from the hip,
// as an angle from straight down (degrees, positive forward) and a share
// of femur and tibia together; how far the tarsus leans from straight down;
// and how much of the body's pitch the leg turns with.
type Held = { angle: number; out: number; lean: number; turns: number };
const HOLDS: Record<'tucked' | 'hanging' | 'reaching', Record<Pair, Held>> = {
  tucked: {
    fore: { angle: 48, out: 0.8, lean: 55, turns: 1 },
    mid: { angle: -28, out: 0.72, lean: -40, turns: 1 },
    hind: { angle: -68, out: 0.88, lean: -78, turns: 1 },
  },
  hanging: {
    fore: { angle: 28, out: 0.9, lean: 22, turns: 0.4 },
    mid: { angle: -6, out: 0.92, lean: -4, turns: 0.4 },
    hind: { angle: -32, out: 0.92, lean: -34, turns: 0.4 },
  },
  reaching: {
    fore: { angle: 38, out: 0.97, lean: 45, turns: 0.3 },
    mid: { angle: 12, out: 0.97, lean: 30, turns: 0.3 },
    hind: { angle: -22, out: 0.97, lean: -30, turns: 0.3 },
  },
};

const blend = (a: Held, b: Held, t: number): Held =>
  ({ angle: mix(a.angle, b.angle, t), out: mix(a.out, b.out, t), lean: mix(a.lean, b.lean, t), turns: mix(a.turns, b.turns, t) });

// Where each foot is held in the air, and the tarsus's lean there: the
// goals a skeleton's legs are posed toward, none of them planted.
export const airGoals = (legs: readonly InsectLeg[], hips: readonly Point[], hold: AirHold): Goal[] => legs.map((leg, i) => {
  const h = blend(blend(HOLDS.tucked[leg.pair], HOLDS.hanging[leg.pair], hold.hang), HOLDS.reaching[leg.pair], hold.reach);
  // Angles from straight down turn the other way to the page's: a nose-up
  // pitch (negative) swings a leg's end forward.
  const down = rad(h.angle - hold.pitch * h.turns);
  const lean = rad(h.lean - hold.pitch * h.turns);
  // A sprawled leg spends some of its length reaching out to the side.
  const length = Math.sqrt(Math.max(0, (h.out * (leg.coxa + leg.femur + leg.tibia)) ** 2 - leg.track ** 2));
  const ankle = { x: hips[i].x + length * Math.sin(down), y: hips[i].y + length * Math.cos(down) };
  const walksOn: Toes = { kind: 'toes', length: leg.tarsus, lean: h.lean - hold.pitch * h.turns, fold: 0 };
  return { kind: 'plant', at: { x: ankle.x + leg.tarsus * Math.sin(lean), y: ankle.y + leg.tarsus * Math.cos(lean) }, contact: 0, walksOn };
});

// How a leg is drawn: each bone's thickness (femur, tibia, tarsus; the
// coxa's, where it is drawn, its own), the dark outline round them, the
// near and far sides' colours for each bone, and how long the claws' hook
// is.
export type LegLook = {
  widths: readonly [number, number, number];
  coxa?: number;
  outline: number;
  ink: string;
  near: readonly [string, string, string];
  far: readonly [string, string, string];
  claw: number;
};

// A leg's bones, root to claws, and the claws' hook: on from the tarsus,
// then bent down to grip.
export function bonesOf(limb: Limb, claw: number): [Point[], Point[], Point[], Point[]] {
  const { hip, knee, ankle, foot } = limb;
  const along = Math.atan2(foot.y - ankle.y, foot.x - ankle.x);
  const tip = { x: foot.x + claw * 0.6 * Math.cos(along), y: foot.y + claw * 0.6 * Math.sin(along) };
  const hook = along + rad(Math.cos(along) >= 0 ? 70 : -70);
  return [[hip, knee], [knee, ankle], [ankle, foot], [foot, tip, { x: tip.x + claw * 0.5 * Math.cos(hook), y: tip.y + claw * 0.5 * Math.sin(hook) }]];
}

// One side's legs as strokes: every outline first, then every bone's colour
// over them, so outlines show only round the legs' silhouettes and never
// across a joint. Named for the lab, which shows and hides each side. A leg
// posed from its trochanter has its coxa drawn up to its socket.
type Drawn = { limb: Limb; socket?: Point };
function side(legs: readonly Drawn[], look: LegLook, far: boolean): Layer[] {
  const name = far ? 'far legs' : 'near legs';
  const colours = far ? look.far : look.near;
  const widths = [...look.widths, look.widths[2] * 0.8];
  const coxa = look.coxa ?? look.widths[0];
  const bones = legs.map(({ limb, socket }) => ({ coxa: socket ? [[socket, limb.hip]] : [], rest: bonesOf(limb, look.claw) }));
  const stroke = (points: Point[], width: number, colour: string): Layer => ({ kind: 'stroke', name, points, width, colour });
  const outlines = bones.flatMap((leg) => [...leg.coxa.map((p) => stroke(p, coxa + 2 * look.outline, look.ink)), ...leg.rest.map((p, b) => stroke(p, widths[b] + 2 * look.outline, look.ink))]);
  const fills = bones.flatMap((leg) => [...leg.coxa.map((p) => stroke(p, coxa, colours[0])), ...leg.rest.map((p, b) => stroke(p, widths[b], colours[Math.min(b, 2)]))]);
  return [...outlines, ...fills];
}

// The legs as layers: the far side's, to go behind the body, and the near
// side's, to go over its edge so they grow out of it. `sockets`: each leg's
// thorax-coxa joint, where its limb is posed from its trochanter.
export function legLayers(legs: readonly InsectLeg[], limbs: readonly Limb[], look: LegLook, sockets?: readonly Point[]): { far: Layer[]; near: Layer[] } {
  const of = (far: boolean) => limbs.flatMap((limb, i) => (legs[i].far === far ? [{ limb, ...(sockets ? { socket: sockets[i] } : {}) }] : []));
  return { far: side(of(true), look, true), near: side(of(false), look, false) };
}

// A rounded shape laid along a bone, `at` (0 to 1) along it, `length` long
// and `width` across: a bumblebee's pollen basket on its hind tibia, packed
// with a load.
export function podAlong(from: Point, to: Point, at: number, length: number, width: number): Point[] {
  const centre = mixPoint(from, to, at);
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  return Array.from({ length: 16 }, (_, i) => {
    const t = (2 * Math.PI * i) / 16;
    const u = (length / 2) * Math.cos(t), v = (width / 2) * Math.sin(t);
    return { x: centre.x + u * Math.cos(a) - v * Math.sin(a), y: centre.y + u * Math.sin(a) + v * Math.cos(a) };
  });
}

export type { Limb };
