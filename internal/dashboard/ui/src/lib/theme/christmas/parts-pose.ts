import manifest from './robin-parts/manifest.json' with { type: 'json' };
import { smooth } from '../math';
import { jointBeside } from '../rig/limb';
import { transformPoint } from '../rig/skeleton/affine';

const pulse = (time: number, start: number, duration: number) => {
  const progress = (time - start) / duration;
  return progress <= 0 || progress >= 1 ? 0 : Math.sin(Math.PI * smooth(progress));
};

export const partsModes = ['alive', 'still', 'breathing', 'blink', 'tilt', 'tail', 'hop', 'peck', 'flight', 'flight-up', 'flight-high-fall', 'flight-forward', 'flight-low-fall', 'flight-down', 'flight-low-rise', 'flight-recovery', 'flight-high-rise'];
export type PartId = 'body' | 'body-peck' | 'head' | 'neck' | 'wing' | 'tail' | 'eyelid'
  | 'leg-near-drumstick' | 'leg-near-tarsus' | 'leg-near-toes' | 'leg-far-drumstick' | 'leg-far-tarsus' | 'leg-far-toes'
  | 'wing-up' | 'wing-down' | 'wing-far-up' | 'wing-far-down' | 'wing-forward' | 'wing-recovery'
  | 'wing-far-forward' | 'wing-far-recovery' | 'leg-near-tucked' | 'leg-far-tucked' | 'wing-shoulder'
  | 'wing-high-fall' | 'wing-low-fall' | 'wing-low-rise' | 'wing-high-rise'
  | 'wing-far-high-fall' | 'wing-far-low-fall' | 'wing-far-low-rise' | 'wing-far-high-rise';

function track(time: number, points: [number, number][]) {
  for (let index = 1; index < points.length; index++) {
    const [end, value] = points[index], [start, previous] = points[index - 1];
    if (time <= end) return previous + (value - previous) * smooth(Math.max(0, (time - start) / (end - start)));
  }
  return points[points.length - 1][1];
}

// What an idle robin does in each 12s besides breathe: it cocks its head,
// quickly, and holds it there; flicks its wings; bobs, its tail going up as
// it dips; and fluffs itself up with a shiver.
const COCKED: [number, number][] = [[0, 0], [1200, 0], [1330, 1], [2350, 1], [2500, -.75], [3500, -.75], [3640, 0], [8500, 0], [8630, .8], [9200, .8], [9340, 0], [12000, 0]];
const twice = (time: number, start: number, duration: number, gap: number) => pulse(time, start, duration) + pulse(time, start + gap, duration);

const wingStates = ['up', 'high-fall', 'forward', 'low-fall', 'down', 'low-rise', 'recovery', 'high-rise'] as const;
function wingDrawing(state: typeof wingStates[number], far = false) {
  const id = ('wing-' + (far ? 'far-' : '') + state) as keyof typeof manifest.parts;
  const p = manifest.parts[id];
  if (!('rootSource' in p)) throw new Error('Missing wing calibration: ' + id);
  return { span: p.projectedSpan, angle: Math.atan2(p.tipSource[1] - p.rootSource[1],
    p.tipSource[0] - p.rootSource[0]) * 180 / Math.PI };
}
function wingStroke(phase: number, far = false) {
  const progress = phase * wingStates.length;
  const index = Math.floor(progress), fraction = progress - index;
  const state = wingStates[index], nextState = wingStates[(index + 1) % wingStates.length];
  const current = wingDrawing(state, far), next = wingDrawing(nextState, far);
  const up = wingDrawing('up').angle, down = wingDrawing('down').angle - 360;
  // A continuous shoulder-to-primary trajectory drives BOTH drawings in a
  // handoff. Perspective profiles change feather shape, not tip location.
  return { state, nextState, blend: smooth(Math.max(0, (fraction - .55) / .45)),
    angle: up + (down - up) * (1 - Math.cos(phase * Math.PI * 2)) / 2,
    span: current.span + (next.span - current.span) * smooth(fraction),
    drawing: current, nextDrawing: next };
}

export function partsViewport(mode: string, reduced = false) {
  if (reduced) return [0, 0, 128, 112];
  if (mode.startsWith('flight')) return [-36, -64, 200, 210];
  if (mode === 'hop') return [-24, -40, 176, 154];
  if (mode === 'peck') return [-12, -8, 152, 133];
  return [0, 0, 128, 112];
}

// Pecking, it tips forward about its hips, up on its legs, and nods the
// rest of the way.
const PECK = { crouch: -3, lean: 36, down: 67, up: 48 };

export function partsPose(elapsed: number, mode = 'alive', reduced = false) {
  const time = Math.max(0, elapsed) % 12000;
  const breathes = !reduced && (mode === 'alive' || mode === 'breathing');
  const breathing = breathes ? (1 - Math.cos(time * Math.PI * 2 / 3000)) / 2 : 0;
  const headBreath = breathes ? (1 - Math.cos((time - 160) * Math.PI * 2 / 3000)) / 2 : 0;
  const tilt = reduced ? 0 : mode === 'tilt' ? Math.sin(time * Math.PI * 2 / 3000)
    : mode === 'alive' ? track(time, COCKED) : 0;
  const flick = reduced ? 0 : mode === 'tail' ? Math.sin(time * Math.PI * 2 / 2000)
    : mode === 'alive' ? 1.3 * twice(time, 5000, 300, 420) + pulse(time, 10900, 500) : 0;
  const bobs = !reduced && mode === 'alive' ? twice(time, 5000, 300, 420) : 0;
  const flutter = !reduced && mode === 'alive' ? twice(time, 4100, 170, 230) : 0;
  const fluff = !reduced && mode === 'alive' ? pulse(time, 9700, 1300) : 0;
  const closed = !reduced && (mode === 'alive' || mode === 'blink')
    && (mode === 'blink' ? time % 2000 > 1500 && time % 2000 < 1630
      : time > 4300 && time < 4430 || time > 9700 && time < 9830);
  const beat = time % 4000;
  const hopping = !reduced && mode === 'hop', pecking = !reduced && mode === 'peck';
  const flying = !reduced && mode.startsWith('flight');
  const lift = hopping ? track(beat, [[0, 0], [1050, 0], [1250, -25], [1540, 0], [4000, 0]]) : 0;
  const crouch = hopping ? track(beat, [[0, 0], [700, 0], [940, 5], [1050, 0], [1540, 0], [1640, 4], [1920, 0], [4000, 0]])
    : pecking ? track(beat, [[0, 0], [700, 0], [1120, PECK.crouch], [1580, PECK.crouch], [2200, 0], [4000, 0]]) : bobs * 4;
  const lean = pecking ? track(beat, [[0, 0], [700, 0], [1120, PECK.lean], [1580, PECK.lean], [2200, 0], [4000, 0]])
    : flying ? 28 : hopping ? -lift * .12 : 3 * bobs + 1.4 * fluff * Math.sin(time / 16);
  const headAngle = pecking ? track(beat, [[0, 0], [700, 0], [1120, PECK.down], [1250, PECK.up], [1350, PECK.down], [1480, PECK.up], [1580, PECK.down], [1900, 14], [2200, 0], [4000, 0]])
    : flying ? -20 : tilt * 14 - 4 * bobs;
  const heldStroke = wingStates.findIndex(state => mode === 'flight-' + state);
  const phase = heldStroke >= 0 ? heldStroke / wingStates.length : time % 600 / 600;
  const nearWing = wingStroke(phase), farWing = wingStroke(mode === 'flight' ? (phase - .035 + 1) % 1 : phase, true);
  return {
    breathing, headBreath, headAngle, flutter, fluff,
    tailAngle: pecking ? -lean * .25 : flying ? -10 : flick * 12, closed,
    flying, pecking, flightMix: flying ? 1 : 0, peckMix: pecking ? 1 : 0, lift, crouch, lean, tuck: -lift / 25,
    bob: flying && mode === 'flight' ? -2 * Math.sin(phase * Math.PI * 2) : 0,
    nearWing: flying ? nearWing : wingStroke(0), farWing: flying ? farWing : wingStroke(0, true),
  };
}

export type PartsPose = ReturnType<typeof partsPose>;

// Articulate shared geometry once; only variant artwork fades at a state change.
export function mixPartsPose(from: PartsPose, to: PartsPose, amount: number): PartsPose {
  if (amount >= 1) return to;
  if (amount <= 0) return from;
  const mix = (a: number, b: number) => a + (b - a) * amount;
  return { ...to, flying: from.flying || to.flying, pecking: from.pecking || to.pecking,
    breathing: mix(from.breathing, to.breathing), headBreath: mix(from.headBreath, to.headBreath),
    headAngle: mix(from.headAngle, to.headAngle),
    flutter: mix(from.flutter, to.flutter), fluff: mix(from.fluff, to.fluff),
    tailAngle: mix(from.tailAngle, to.tailAngle), lift: mix(from.lift, to.lift),
    crouch: mix(from.crouch, to.crouch), lean: mix(from.lean, to.lean), tuck: mix(from.tuck, to.tuck),
    bob: mix(from.bob, to.bob), flightMix: mix(from.flightMix, to.flightMix), peckMix: mix(from.peckMix, to.peckMix),
    nearWing: to.flying ? to.nearWing : from.nearWing, farWing: to.flying ? to.farWing : from.farWing };
}

// Where each part turns, in the drawing's units, measured on the drawing
// and kept with its parts (the manifest's joints), for the rig below and
// the lab's skeleton. The head's small turns (a tilt, a look up) are at the
// skull, behind the eye; past those it nods from the neck's base, as a
// peck does. The body leans about the hip and breathes from its belly's
// floor. A grounded leg bends at its knee in the belly and its ankle where
// it leaves it, and, tucked up in a hop, turns at the ankle; a tucked flight
// leg turns where it leaves the belly.
const at = ([x, y]: readonly number[]): readonly [number, number] => [x, y];
const { joints } = manifest;
export const partsPivots = {
  skull: at(joints.skull), neckBase: at(joints.neckBase), hip: at(joints.hip), body: at(joints.body), tail: at(joints.tail),
  shoulder: at(joints.shoulder), farShoulder: at(joints.farShoulder),
  nearKnee: at(joints.nearKnee), nearAnkle: at(joints.nearAnkle), nearToes: at(joints.nearToes),
  farKnee: at(joints.farKnee), farAnkle: at(joints.farAnkle), farToes: at(joints.farToes), nearFoot: at(joints.nearFoot), farFoot: at(joints.farFoot),
  nearTucked: at(joints.nearTucked), farTucked: at(joints.farTucked),
};
// How far the head turns at the skull at most, either way; the rest of a
// turn is the neck's.
const SKULL = 12;
export const headTurns = (angle: number) => {
  const skull = Math.max(-SKULL, Math.min(SKULL, angle));
  return { skull, neck: angle - skull };
};

// A standing leg as a bird's: the knee in the belly, carried by the body
// as it crouches and leans (not by its breath, which is the belly's), the
// drumstick down and back from it to the ankle, and the bare tarsus down
// and forward to the toes, which stay planted. Each bone keeps its length,
// so a crouch closes the ankle and bends the knee, as a bird's do, rather
// than squashing the leg. Each piece is turned about its joint from where it
// stands at rest.
type Pt = readonly [number, number];
type StandingLeg = { knee: Pt; ankle: Pt; toes: Pt };
const apart = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const direction = (a: Pt, b: Pt) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
const ankleAt = (leg: StandingLeg, knee: Pt, side: 1 | -1): Pt => {
  const at = jointBeside({ x: knee[0], y: knee[1] }, { x: leg.toes[0], y: leg.toes[1] }, apart(leg.knee, leg.ankle), apart(leg.ankle, leg.toes), side);
  return [at.x, at.y];
};
// Of the two places the ankle could be, the one where it stands at rest:
// behind the line from the knee to the toes.
const ankleSide = (leg: StandingLeg): 1 | -1 => (apart(ankleAt(leg, leg.knee, 1), leg.ankle) <= apart(ankleAt(leg, leg.knee, -1), leg.ankle) ? 1 : -1);
const NEAR_LEG: StandingLeg = { knee: partsPivots.nearKnee, ankle: partsPivots.nearAnkle, toes: partsPivots.nearToes };
const FAR_LEG: StandingLeg = { knee: partsPivots.farKnee, ankle: partsPivots.farAnkle, toes: partsPivots.farToes };
const SIDES = { near: ankleSide(NEAR_LEG), far: ankleSide(FAR_LEG) };

// The leg's pieces' turns, the body's bones placed by `skeletal`; tucked
// up in a hop, the whole leg turned `tuck` degrees at the ankle.
function standing(leg: StandingLeg, side: 1 | -1, skeletal: string, tuck: number) {
  const [kx, ky] = transformPoint(skeletal, leg.knee[0], leg.knee[1]);
  const knee: Pt = [kx, ky], ankle = ankleAt(leg, knee, side);
  const tucked = `rotate(${tuck} ${ankle[0]} ${ankle[1]})`;
  return {
    drumstick: `${tucked} translate(${ankle[0] - leg.ankle[0]} ${ankle[1] - leg.ankle[1]}) rotate(${direction(ankle, knee) - direction(leg.ankle, leg.knee)} ${leg.ankle[0]} ${leg.ankle[1]})`,
    tarsus: `${tucked} rotate(${direction(leg.toes, ankle) - direction(leg.toes, leg.ankle)} ${leg.toes[0]} ${leg.toes[1]})`,
    toes: tucked,
  };
}

// Shared by the live SVG rig and the deterministic exported motion preview.
export function partsTransforms(pose: ReturnType<typeof partsPose>, exploded = false) {
  const wing = (stroke: ReturnType<typeof wingStroke>, x: number, y: number) =>
    `translate(${x} ${y}) rotate(${stroke.angle - stroke.drawing.angle - pose.lean}) scale(${stroke.span / stroke.drawing.span}) translate(${-x} ${-y})`;
  const { skull: [kx, ky], neckBase: [nx, ny], hip: [px, py], body: [bx, by], tail: [tx, ty], shoulder: [sx, sy], farShoulder: [fx, fy],
    nearTucked, farTucked } = partsPivots;
  const turns = headTurns(pose.headAngle);
  const skeletal = `translate(0 ${pose.crouch}) rotate(${pose.lean} ${px} ${py})`;
  const body = `${skeletal} translate(${bx} ${by}) scale(${1 + pose.breathing * .018 + pose.fluff * .075} ${1 + pose.breathing * .03 + pose.fluff * .05}) translate(${-bx} ${-by})`;
  const near = standing(NEAR_LEG, SIDES.near, skeletal, pose.tuck * 12), far = standing(FAR_LEG, SIDES.far, skeletal, -pose.tuck * 10);
  const leg = (transform: string, spread: string) => (exploded ? spread : transform);
  return {
    rig: exploded ? '' : `translate(${-5 * pose.flightMix} ${pose.lift + (-12 + pose.bob) * pose.flightMix})`,
    body: exploded ? 'translate(0 15)' : body,
    head: exploded ? 'translate(8 -14)' : `translate(0 ${pose.headBreath * -.45}) rotate(${turns.neck} ${nx} ${ny}) rotate(${turns.skull} ${kx} ${ky})`,
    neck: exploded ? 'translate(16 4)' : `rotate(${turns.neck} ${nx} ${ny})`,
    tail: exploded ? 'translate(-6 5)' : `rotate(${pose.tailAngle} ${tx} ${ty})`,
    wing: exploded ? 'translate(-17 -8)' : pose.flying ? wing(pose.nearWing, sx, sy) : `rotate(${pose.breathing * -.6} ${sx} ${sy})`,
    farWing: exploded ? 'translate(20 -16)' : wing(pose.farWing, fx, fy),
    foldedWing: exploded ? 'translate(-17 -8)' : `rotate(${pose.breathing * -.6 + pose.flutter * 20} ${sx} ${sy})`,
    // The cover's feathers point down-left (150 degrees) in its source.
    // Align them to the continuous wing trajectory, not the selected drawing.
    shoulder: exploded ? 'translate(-17 -8)' : `rotate(${pose.nearWing.angle + 360 - 150 - pose.lean} ${sx} ${sy})`,
    farDrumstick: leg(far.drumstick, 'translate(-8 5)'), farTarsus: leg(far.tarsus, 'translate(-8 5)'), farToes: leg(far.toes, 'translate(-8 5)'),
    nearDrumstick: leg(near.drumstick, 'translate(8 5)'), nearTarsus: leg(near.tarsus, 'translate(8 5)'), nearToes: leg(near.toes, 'translate(8 5)'),
    flightFarLeg: exploded ? 'translate(-8 5)' : `rotate(-28 ${farTucked[0]} ${farTucked[1]})`,
    flightNearLeg: exploded ? 'translate(8 5)' : `rotate(-28 ${nearTucked[0]} ${nearTucked[1]})`,
  };
}

// One layer plan for the live SVG and exported previews, including occlusion.
export function partsLayers(pose: ReturnType<typeof partsPose>, exploded = false, showNeck = true) {
  const t = partsTransforms(pose, exploded);
  const layer = (id: PartId, ...transforms: string[]): { id: PartId; transform: string; nextId?: PartId; blend?: number; nextAdjustment?: string; opacity?: number } => ({ id, transform: transforms.filter(Boolean).join(' ') });
  const airborne = pose.flightMix > 0, grounded = pose.flightMix < 1;
  const fade = (value: ReturnType<typeof layer>, opacity: number) => ({ ...value, opacity });
  const flightWing = (far: boolean, stroke: ReturnType<typeof wingStroke>, transform: string) => {
    const [x, y] = far ? partsPivots.farShoulder : partsPivots.shoulder;
    return {
      ...layer(('wing-' + (far ? 'far-' : '') + stroke.state) as PartId, t.rig, t.body, transform),
      nextId: ('wing-' + (far ? 'far-' : '') + stroke.nextState) as PartId, blend: stroke.blend,
      nextAdjustment: `translate(${x} ${y}) rotate(${stroke.drawing.angle - stroke.nextDrawing.angle}) scale(${stroke.drawing.span / stroke.nextDrawing.span}) translate(${-x} ${-y})`,
    };
  };
  return [
    ...(airborne ? [fade(flightWing(true, pose.farWing, t.farWing), pose.flightMix),
      fade(layer('leg-far-tucked', t.rig, t.body, t.flightFarLeg), pose.flightMix)] : []),
    // Both legs come down from under the belly; only the near toes are
    // drawn over the rest.
    ...(grounded ? [layer('leg-far-drumstick', t.rig, t.farDrumstick), layer('leg-far-tarsus', t.rig, t.farTarsus), layer('leg-far-toes', t.rig, t.farToes),
      layer('leg-near-drumstick', t.rig, t.nearDrumstick), layer('leg-near-tarsus', t.rig, t.nearTarsus)].map((l) => fade(l, 1 - pose.flightMix)) : []),
    { ...layer(pose.peckMix === 1 ? 'body-peck' : 'body', t.rig, t.body),
      ...(pose.peckMix > 0 && pose.peckMix < 1 ? { nextId: 'body-peck' as const, blend: pose.peckMix } : {}) },
    layer('tail', t.rig, t.body, t.tail),
    ...(showNeck ? [layer('neck', t.rig, t.body, t.neck)] : []),
    layer('head', t.rig, t.body, t.head),
    ...(pose.closed ? [layer('eyelid', t.rig, t.body, t.head)] : []),
    ...(airborne ? [fade(layer('leg-near-tucked', t.rig, t.body, t.flightNearLeg), pose.flightMix)] : []),
    ...(grounded ? [fade(layer('wing', t.rig, t.body, t.foldedWing), 1 - pose.flightMix)] : []),
    ...(airborne ? [fade(flightWing(false, pose.nearWing, t.wing), pose.flightMix),
      fade(layer('wing-shoulder', t.rig, t.body, t.shoulder), pose.flightMix)] : []),
    ...(grounded ? [fade(layer('leg-near-toes', t.rig, t.nearToes), 1 - pose.flightMix)] : []),
  ];
}

// Every drawing each layer of the plan above can show, back to front. A live
// robin mounts each drawing once and only shows or hides it: an image mounted
// mid-play, or one whose href is swapped, paints nothing or its old picture
// in the new place until the file arrives, a flash wherever it is uncached.
export const partsSlots: readonly (readonly PartId[])[] = [
  ['wing-far-up', 'wing-far-high-fall', 'wing-far-forward', 'wing-far-low-fall', 'wing-far-down', 'wing-far-low-rise', 'wing-far-recovery', 'wing-far-high-rise'],
  ['leg-far-tucked'], ['leg-far-drumstick'], ['leg-far-tarsus'], ['leg-far-toes'], ['leg-near-drumstick'], ['leg-near-tarsus'],
  ['body', 'body-peck'], ['tail'], ['neck'], ['head'], ['eyelid'], ['leg-near-tucked'], ['wing'],
  ['wing-up', 'wing-high-fall', 'wing-forward', 'wing-low-fall', 'wing-down', 'wing-low-rise', 'wing-recovery', 'wing-high-rise'],
  ['wing-shoulder'], ['leg-near-toes'],
];

// The plan laid onto the fixed slots: a slot the plan leaves out, and a
// drawing it does not use, get no weight. A hidden half of a cross-fade
// leaves the other drawn alone, whole.
export function partsSlotLayers(pose: ReturnType<typeof partsPose>, exploded = false, showNeck = true, hidden: readonly string[] = []) {
  const layers = partsLayers(pose, exploded, showNeck);
  return partsSlots.map(ids => {
    const layer = layers.find(each => ids.includes(each.id));
    if (!layer) return { transform: '', opacity: 0, blend: 0, drawings: ids.map(id => ({ id, weight: 0, adjustment: '' })) };
    const blend = layer.nextId && layer.blend && !hidden.includes(layer.id) && !hidden.includes(layer.nextId) ? layer.blend : 0;
    const weight = (id: PartId) => id === layer.id ? 1 - blend : blend && id === layer.nextId ? blend : 0;
    return { transform: layer.transform, opacity: layer.opacity ?? 1, blend,
      drawings: ids.map(id => ({ id, weight: weight(id), adjustment: blend && id === layer.nextId ? layer.nextAdjustment ?? '' : '' })) };
  });
}
