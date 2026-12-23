import type { Point } from '../pointer';
import { beatsFor, flexion, flightAt, flightLift, gaitPhase, onSoles, restingFeet, stepping, type Gait, type Landings, type Step } from '../rig/gait';
import { gazeFrom } from '../rig/gaze';
import { blinking, breath, glancing } from '../rig/life';
import { lidLayers, turnAbout, type Foot, type Frame, type Fur, type LimbArt, type RigPose, type Turn } from '../rig/rig';
import { compose } from '../rig/skeleton/compose';
import { head, MAMMAL, picture, spine, tetrapod, type HingedArtLeg } from '../rig/skeleton/tetrapod';
import type { Goal } from '../rig/skeleton/types';
import { hash } from '../seed';
import bodyArt from './hare-body.webp';
import earsArt from './hare-ears.webp';
import foreToesFurArt from './hare-fore-toes-fur.webp';
import foreToesArt from './hare-fore-toes.webp';
import forefootFurArt from './hare-forefoot-fur.webp';
import forefootArt from './hare-forefoot.webp';
import forelegFurArt from './hare-foreleg-fur.webp';
import forelegArt from './hare-foreleg.webp';
import headArt from './hare-head.webp';
import { HARE_BODY, HARE_EARS, HARE_FORE_TOES, HARE_FOREFOOT, HARE_FORELEG, HARE_HEAD, HARE_HIND_FOOT, HARE_HIND_TOES, HARE_SHANK, HARE_THIGH, HARE_UPPER_ARM } from './outlines';
import hindFootFurArt from './hare-hind-foot-fur.webp';
import hindFootArt from './hare-hind-foot.webp';
import hindToesFurArt from './hare-hind-toes-fur.webp';
import hindToesArt from './hare-hind-toes.webp';
import shankFurArt from './hare-shank-fur.webp';
import shankArt from './hare-shank.webp';
import thighFurArt from './hare-thigh-fur.webp';
import thighArt from './hare-thigh.webp';
import upperArmFurArt from './hare-upper-arm-fur.webp';
import upperArmArt from './hare-upper-arm.webp';

// The brown hare put together from its parts: a torso with its tail, chest
// and neck, a head over the neck's soft top, its ears behind the head, and
// four long legs, each made of furred leg art laid along a leg posed in
// code, all hung on its skeleton (rig/skeleton). Facing right, on the ledge at ANCHOR. The parts were cut from one
// drawing of the hare standing square (design-docs/hares/hare-standing.png),
// and every size and place below is in that drawing's units, as export.py
// prints them; every picture is on one scale, its eye's.
//
// Its legs are a hare's (design-docs/hares/README.md): a hind leg's hip up
// in the rump, the thigh down and forward to the stifle (the true knee) at
// the flank, the shank back down to the hock (the ankle, its point the
// heel), and the long hind foot from the hock to the toes; a foreleg's
// shoulder in the chest, the upper arm back to the elbow, the long forearm
// down to the wrist (the carpus), and the short forefoot. Sitting, grazing
// and boxing it rests on the whole long hind foot, sole down from the hock
// (onSoles); running, it is on its toes.

// Page pixels per drawing unit, for every pose.
export const SCALE = 1.5;
const GROUND = 23.26;
const ANCHOR = { x: 12, y: GROUND };
const FRAME: Frame = { width: 24.5, height: 24.4, anchor: ANCHOR, scale: SCALE };
const BODY = { x: 1, y: 6.72, width: 20.25, height: 11 };
const HEAD = { x: 16.6, y: 5.99, width: 6.83, height: 6.58 };
const EARS = { x: 14.44, y: 1.14, width: 5.83, height: 7.42 };
// The head turns about the top of the neck; the ears about their base.
const NECK = { x: 17.8, y: 10.6 };
const EAR_BASE = { x: 18.4, y: 7.6 };
const EYE = { x: 20.62, y: 8.6 };
const NOSE = { x: 23.1, y: 9.9 };
// The body turns about its hips.
const HIPS = { x: 7.4, y: 13.6 };
// The standing drawing, for the lab to lay over the rig: where it sits.
export const REFERENCE = { x: 1, y: 1, width: 22.5, height: 22.42 };

const FACE: Fur = { fill: '#d39552', outline: '#0b0503' };
const HIND_TOES: Foot = { src: hindToesArt, fur: hindToesFurArt, width: 2.58, height: 1.17, heel: { x: 0.41, y: 0.54 }, outline: HARE_HIND_TOES };
const FORE_TOES: Foot = { src: foreToesArt, fur: foreToesFurArt, width: 1.67, height: 0.75, heel: { x: 0.33, y: 0.13 }, outline: HARE_FORE_TOES };
// Each bone its own piece: the hind leg's haunch, its lean shank narrowing
// to the heel's point, and its long furred foot; the foreleg's upper arm,
// slim forearm and short forefoot. In the thigh picture, the hip lies
// inside the rounded haunch, and the knee inside its narrow tip; both image
// passes use those same centres.
const HIND_ART: LimbArt = {
  bone: hindFootArt, boneFur: hindFootFurArt, boneOutline: HARE_HIND_FOOT, knee: true, foot: HIND_TOES,
  thigh: { src: thighArt, fur: thighFurArt, anchors: { start: 0.25, end: 0.88 }, outline: HARE_THIGH }, shank: { src: shankArt, fur: shankFurArt, outline: HARE_SHANK },
};
const FORE_ART: LimbArt = {
  bone: forefootArt, boneFur: forefootFurArt, boneOutline: HARE_FOREFOOT, knee: true, foot: FORE_TOES,
  thigh: { src: upperArmArt, fur: upperArmFurArt, outline: HARE_UPPER_ARM }, shank: { src: forelegArt, fur: forelegFurArt, outline: HARE_FORELEG },
};
const LEG_WIDTH = 1.25;
// A long foot laid flat rests its bone on the ledge, as thick as the leg,
// a pixel above its edge, on the rule's line: a row of tabs can start a
// fraction of a pixel above a heading's bottom edge, and is never touched,
// not even by a turned piece's box.
const FEET = GROUND - LEG_WIDTH / 2 - 0.7;

// Measured against the standing drawing: the near hind leg's hip in the
// rump, stifle at the flank, hock well off the ground, and the long foot
// (the bone up from the toes) slanting down and forward to the toes; the
// near foreleg near upright from the shoulder, the elbow behind the chest,
// the wrist just off the ground. The far pair a little apart from the near,
// as they would be seen.
// Skeletal baselines, rather than the visible fur's segment lengths:
// tibia/femur 148.2/132.4 = 1.12 (Fostowicz-Frelik 2007, Table 3),
// radius/humerus 102/113 = 0.90 (Williams et al. 2007, Table 4).
// Sources and the projected pose tuning are in design-docs/hares/README.md.
// Each joint turns against the bone above it (rig/skeleton/hinge.ts): the knee
// within its limits; the forefoot from the forearm as far as it folds back off
// the ground and its planted lean tips it, though planted the wrist bears
// little fold, so a forearm brought down low (grazing, crouched) lays the
// forefoot flat along it; the long hind foot from the shank, folding the other
// way as it swings (a negative fold), up against the shank as far as a hock
// folds, never through it, so the foot tucks up under the body, as a bounding
// hare's do, where the gait aims it close under the hip. Its own reach could
// not take it there. Off the ground the toes ease out of their planted turn: a
// hind foot's to near its line, still lifted a little to clear the ground as it
// swings low, a forepaw's a little curled under.
const HIND_LEG = {
  art: HIND_ART, width: LEG_WIDTH, thigh: 4.2, shin: 4.7, bend: 1, jointLimits: { min: 40, max: 175 }, fore: false, haunch: 3.8, taper: true, reach: 0.5,
  walksOn: { kind: 'toes', length: 3.5, lean: 35, fold: -100 }, paw: { limits: { min: -75, max: 65 } }, digits: -20,
} as const;
const FORE_LEG = {
  art: FORE_ART, width: LEG_WIDTH, thigh: 4.4, shin: 4, bend: -1, jointLimits: { min: 30, max: 175 }, fore: true, haunch: 1.6, reach: -0.2,
  walksOn: { kind: 'toes', length: 1, lean: 30, fold: 45 }, paw: { limits: { min: -80, max: 75 }, planted: { min: -75, max: 15 } }, digits: 20,
} as const;
const LEGS: HingedArtLeg[] = [
  { ...HIND_LEG, hip: { x: 5.8, y: 13.1 }, far: true },
  { ...FORE_LEG, hip: { x: 18.2, y: 13.9 }, far: true },
  { ...HIND_LEG, hip: { x: 7.4, y: 13.6 }, far: false },
  { ...FORE_LEG, hip: { x: 17.1, y: 14.2 }, far: false },
];

// Grazing it lopes (the slow hop): a forefoot, then the other, then the hind
// pair swung forward together, landing near them; no flight. Running it
// half-bounds: forefeet one after the other, the hind pair together landing
// ahead of where the forefeet were set, then a long flight stretched out
// after the hind feet push off. Beats in LEGS' order.
const LOPE_LANDINGS: Landings = { fore: { near: 0, far: 0.12 }, hind: { near: 0.5, far: 0.5 } };
const BOUND_LANDINGS: Landings = { fore: { near: 0, far: 0.07 }, hind: { near: 0.4, far: 0.4 } };
export const LOPE: Gait = { stride: 4, lift: 1.8, stance: 0.55, beats: beatsFor(LEGS, LOPE_LANDINGS) };
export const BOUND: Gait = { stride: 13, lift: 3.5, stance: 0.27, beats: beatsFor(LEGS, BOUND_LANDINGS) };
// How high the body flies in a bound's longest flight.
const FLIGHT = 1.5;
// Running, the body is carried lower than standing, its legs more bent.
const CROUCH = 1.9;
// Flying between ledges, it is stretched out low, its back near level.
const LEAP_LOW = 2.9;

// How far the head turns toward a cursor, and from how far it notices one.
const LOOK = 14;
const LOOK_REACH = 160;

// What the hare is doing, as far as the drawing goes.
export type HarePose = 'stand' | 'graze' | 'sit' | 'alert' | 'lope' | 'bound' | 'leap' | 'box';
// walked: distance moved (page px), which drives its steps; seed: its own
// blinks and twitches; leapt: how far through a leap, 0 to 1.
export type RigHare = { pose: HarePose; walked: number; seed: number; leapt?: number };
// What the drawing needs besides the hare: the time, how far its head is
// turned toward the cursor (eased by the caller), and whether motion is
// reduced.
export type HareLook = { now: number; gaze: number; still: boolean };

// How far the head would turn toward the cursor, standing at `at` on the
// page facing dir (see gazeFrom).
export const gazeAt = gazeFrom({ eye: EYE, anchor: ANCHOR, scale: SCALE, look: LOOK, reach: LOOK_REACH });

// How the hare stands: its body's turn, its head's (positive turns the nose
// down), its ears' (negative lays them back), which legs (on their soles or
// toes), where its feet go, where each is in its step, and how its paws
// are held off the ground (free, and how far folded), where they are.
type Held = { contact?: number; fold?: number; digits?: number };
type Stance = { body: Turn; head: number; ears: number; legs: readonly HingedArtLeg[]; feet: (hips: readonly Point[]) => Point[]; steps: Step[]; held?: (leg: HingedArtLeg) => Held | undefined };

// Feet planted on the ledge, fore and hind each set this far from its hip.
const planted = (foreBy: number, hindBy: number) => (hips: readonly Point[]) => hips.map((h, i) => ({ x: h.x + (LEGS[i].fore ? foreBy : hindBy), y: FEET }));
const still = (body: Turn, head: number, ears: number, legs: readonly HingedArtLeg[] = LEGS, feet = (hips: readonly Point[]) => restingFeet(LEGS, hips, FEET)): Stance =>
  ({ body, head, ears, legs, feet, steps: [] });

// An ear flick now and then, grazing: a quick twitch at a seeded moment in
// each 3.1s, still in between.
function flick(seed: number, now: number): number {
  const n = Math.floor(now / 3100);
  const t = (now - n * 3100 - hash(seed * 53 + n) * 2600) / 260;
  return t < 0 || t > 1 ? 0 : -9 * Math.sin(Math.PI * t);
}

// In a bound's long flight, after the hind feet push off, the hare flies
// stretched out: hind legs trailing far behind, forelegs reaching for the
// ground ahead (design-docs/hares/hare-pose-bound-reach.png). The swinging
// feet are drawn toward that, most at mid-flight.
const TRAIL = { x: -8, y: 5 };
const REACH = { x: 6, y: 6 };
const stretchOf = (phase: number) => {
  const flight = flightAt(phase, BOUND);
  return !flight || flight.length < 0.2 ? 0 : Math.sin(Math.PI * flight.t);
};
function stretched(feet: readonly Point[], hips: readonly Point[], phase: number): Point[] {
  const w = stretchOf(phase);
  if (!w) return [...feet];
  return feet.map((f, i) => {
    const to = LEGS[i].fore ? REACH : TRAIL;
    return { x: f.x + (hips[i].x + to.x - f.x) * w, y: f.y + (hips[i].y + to.y - f.y) * w };
  });
}

// How far a boxing forepaw's toes curl under from the bone up to them.
const FIST = 75;

// How far through its tuck a hind foot folds in a lope's low swing.
const LOPE_TUCK = 0.6;
// How long after its head its ears go round (ms).
const EARS_AFTER = 260;

// Flying between ledges, the hind legs stream out behind, the hock opened
// so the long foot runs on near in line with the shank, its toes trailing
// after it.
const TRAILING_FOLD = -0.65;
const TRAILING_TOES = 10;
// Reaching to land, the forepaws' toes tipped down for the ground.
const REACHING_TOES = 50;

// Each tuned against its key pose (design-docs/hares/hare-pose-*.png, laid
// over the rig in the critters lab).
function stance(hare: RigHare, look: HareLook): Stance {
  const walked = hare.walked / SCALE;
  switch (hare.pose) {
    case 'graze': {
      // Low on its folded hind legs, nose to the grass, its jaw working;
      // now and then it lifts its head to look, chewing still.
      const chew = 1.5 * Math.sin(look.now / 140);
      const wary = look.still ? 0 : Math.max(0, glancing(hare.seed, look.now) - 0.35) / 0.65;
      return still(turnAbout(12 - 5 * wary, HIPS, 0, 2.2), 48 - 26 * wary + chew, -26 - 6 * wary + flick(hare.seed, look.now), onSoles(LEGS, 1), planted(1.2, 2.6));
    }
    case 'sit': {
      // Up on its haunches, the long hind feet flat. Keep the shoulders
      // low enough for the forelegs to reach without stretching a bone. It
      // looks about, its ears going round after its head does.
      const about = look.still ? 0 : look.gaze || -7 * glancing(hare.seed, look.now);
      const after = look.still ? 0 : -7 * glancing(hare.seed, look.now - EARS_AFTER);
      return still(turnAbout(-23, HIPS, -0.82, 3), 19 + about, -6 - about + (look.gaze ? 0 : after) + flick(hare.seed, look.now), onSoles(LEGS, 1), planted(0.3, 3.2));
    }
    case 'alert':
      // Crouched low and still, ears up, head toward what it heard.
      return still(turnAbout(-4, HIPS, 0, 5), -4 + look.gaze, -22 - look.gaze, onSoles(LEGS, 1), planted(1.6, 2.4));
    case 'lope': {
      const phase = gaitPhase(walked, LOPE);
      const arch = Math.sin(2 * Math.PI * phase);
      // Its low swings tuck a hind foot only part way up, and skim the
      // grass with the toes held as they stand, which hung would catch it.
      const { feet, steps } = stepping(LEGS, walked, FEET, LOPE);
      const skimming = (leg: HingedArtLeg) => (leg.walksOn?.kind === 'toes' ? leg.walksOn.lean - 90 : undefined);
      const held = (leg: HingedArtLeg): Held => (leg.fore ? { digits: skimming(leg) } : { fold: LOPE_TUCK * flexion(steps[LEGS.indexOf(leg)]), digits: skimming(leg) });
      return { body: turnAbout(3 * arch, HIPS, 0, 2.2 - 0.4 * Math.abs(arch)), head: 6 - 3 * arch, ears: -80, legs: LEGS, feet, steps, held };
    }
    case 'bound': {
      // Nose down as the forefeet take the landing, up as the hind feet
      // drive; the head steadied against it; ears laid back along the back.
      const phase = gaitPhase(walked, BOUND);
      const pitch = 5 * Math.sin(2 * Math.PI * (phase - 0.1));
      const { feet, steps } = stepping(LEGS, walked, FEET, BOUND);
      // Stretched out behind, a hind leg's hock opens as far as it trails,
      // and folds again to tuck the foot up under the body.
      const open = 1 - stretchOf(phase);
      const held = (leg: HingedArtLeg): Held | undefined => (leg.fore ? undefined : { fold: flexion(steps[LEGS.indexOf(leg)]) * open });
      return { body: turnAbout(pitch, HIPS, 0, CROUCH - flightLift(phase, BOUND, FLIGHT)), head: -0.7 * pitch, ears: -88, legs: LEGS, feet: (hips) => stretched(feet(hips), hips, phase), steps, held };
    }
    case 'leap': {
      // Stretched out through the flight: nose up as it leaves, down as it
      // comes to land, forelegs reaching and hind legs trailing.
      const t = hare.leapt ?? 0.5;
      const reach = (h: Point, i: number): Point => (LEGS[i].fore
        ? { x: h.x + 3.8 + 0.9 * t, y: h.y + 3.9 - 0.7 * t }
        : { x: h.x - 8.5 + 5 * t, y: h.y + 3.5 - t });
      // Both pairs free: the hind feet trailing, the forepaws reaching.
      const held = (leg: HingedArtLeg): Held => (leg.fore ? { contact: 0, fold: -0.2, digits: REACHING_TOES } : { contact: 0, fold: TRAILING_FOLD, digits: TRAILING_TOES });
      return { body: turnAbout(-8 + 14 * t, HIPS, 0, LEAP_LOW), head: 6 - 9 * t, ears: -88, legs: LEGS, feet: (hips) => hips.map(reach), steps: [], held };
    }
    case 'box': {
      // Reared up on the long hind feet, forepaws striking in turn.
      const beat = (i: number) => 0.5 + 0.5 * Math.sin(look.now / 170 + (i === 1 ? Math.PI : 0) + hare.seed);
      const paw = (h: Point, i: number): Point => (LEGS[i].fore
        ? { x: h.x + 1.5 + 3 * beat(i), y: h.y + 0.5 - 1.5 * beat(i) }
        : { x: h.x + 2.6, y: FEET });
      // Its forepaws are off the ground, hanging from the wrist unfolded,
      // the toes curled into fists.
      return { ...still(turnAbout(-70, HIPS, 0, 2.2), 62, -55, onSoles(LEGS, 1), (hips) => hips.map(paw)), held: (leg) => (leg.fore ? { contact: 0, fold: 0, digits: FIST } : undefined) };
    }
    default:
      return still(turnAbout(0, HIPS), look.gaze, 0);
  }
}

// Moving poses held still become the crouch; under reduced motion nothing
// keeps time, so the jaw, the ears and the forepaws are held too.
const MOVING: readonly HarePose[] = ['lope', 'bound', 'leap', 'box'];

// Its skeleton: the body turning about its hips (breathing, sat up or
// alert, with the head inside it), the head on its neck with the ears, eye
// and nose on it, and each leg from its hip (or shoulder). Drawn with the
// far legs behind it, the ears behind the head, the near legs' fur over
// its edge. Its marks on the head turn with the body but never breathe.
const HARE = tetrapod(MAMMAL, {
  frame: FRAME,
  root: 'body',
  joints: [
    { id: 'body', parent: null, role: spine(2), at: HIPS, name: 'pelvis (the body turns about its hips)' },
    { id: 'skull', parent: 'body', role: spine(0), at: NECK, name: 'head joint (neck)' },
    { id: 'ears', parent: 'skull', role: head(0), at: EAR_BASE, name: 'ear base' },
    { id: 'eye', parent: 'skull', role: head(1), at: EYE, name: 'eye' },
    { id: 'nose', parent: 'skull', role: head(2), at: NOSE, name: 'nose' },
  ],
  bones: [{ from: 'skull', to: 'body', name: 'neck line (head joint to the hips)' }, { from: 'nose', to: 'skull', name: 'skull' }],
  legs: LEGS,
  ground: () => FEET,
  order: [picture('body', 'body', bodyArt, BODY, HARE_BODY), picture('ears', 'ears', earsArt, EARS, HARE_EARS), picture('head', 'skull', headArt, HEAD, HARE_HEAD), 'eyelid'],
  shapes: [{ id: 'eyelid', on: 'skull' }],
  guides: (at) => [
    { name: 'neck', at: 'skull', unsquashed: true }, { name: 'ear base', at: 'ears', unsquashed: true },
    { name: 'eye', at: 'eye', unsquashed: true }, { name: 'nose', at: 'nose', unsquashed: true },
    ...LEGS.map((leg) => ({ name: leg.fore ? 'shoulder' : 'hip', at: at(leg, 0) })),
    ...LEGS.flatMap((leg) => (leg.fore ? ['elbow', 'wrist (carpus)', 'toes'] : ['stifle (knee)', 'hock (ankle)', 'toes']).map((name, k) => ({ name, at: at(leg, k + 1) }))),
  ],
});

export function hareRig(hare: RigHare, look: HareLook): RigPose {
  const held = look.still ? { ...look, now: 0, gaze: 0 } : look;
  const { body, head: angle, ears, legs: specs, feet, steps, held: holds } = stance(look.still && MOVING.includes(hare.pose) ? { ...hare, pose: 'alert' } : hare, held);
  const breathing = hare.pose === 'sit' || hare.pose === 'alert' ? 1 + (look.still ? 0 : 0.02 * breath(hare.seed, look.now, 2400)) : 1;
  const joints = { body: { squash: { by: breathing } }, skull: { angle }, ears: { angle: ears } };
  // Each foot on what this pose stands it on: its sole, its toes.
  const goals = feet(HARE.hips({ root: body, joints })).map((at, i): Goal => ({ kind: 'plant', at, step: steps[i], walksOn: specs[i].walksOn, ...holds?.(LEGS[i]) }));
  const shapes = { eyelid: lidLayers(!look.still && blinking(hare.seed, look.now), EYE, 0.75, FACE) };
  return compose(HARE.body, () => ({ root: body, joints, limbs: HARE.limbs(goals), show: {}, z: {}, shapes }), look.now);
}
