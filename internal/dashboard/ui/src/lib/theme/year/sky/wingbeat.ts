import { fract, mix, rad, smooth } from '../../math';
import type { Point } from '../../pointer';

// The far-off birds and bats, as a strip of frames through one beat of their
// wings. They are only shadows a few pixels across, but a wing is read by how
// it bends, so each frame is drawn from a skeleton that beats in three
// dimensions, seen from below and a little from the side. A wing goes down
// spread and comes up folded, its hand always a little behind its arm, and
// the body bobs against it.

// Forward, up, and out to the far side; a wing is about 1 long.
type Spot = { f: number; u: number; o: number };
const add = (a: Spot, b: Spot): Spot => ({ f: a.f + b.f, u: a.u + b.u, o: a.o + b.o });
const between = (a: Spot, b: Spot, t: number): Spot => ({ f: mix(a.f, b.f, t), u: mix(a.u, b.u, t), o: mix(a.o, b.o, t) });

// How a species beats. Angles in degrees: raised up, and swept back.
type Species = {
  arm: number;
  hand: number;
  // The arm at the top and the bottom of its beat.
  raised: readonly [top: number, bottom: number];
  // What the hand adds to the arm, spread on the way down and folded on the
  // way up: how far it droops from it, and how far it sweeps back.
  droop: readonly [spread: number, folded: number];
  sweep: readonly [spread: number, folded: number];
  // How far the body rises and sinks, as a share of a wing.
  heave: number;
};

export const BIRD: Species = { arm: 0.44, hand: 0.6, raised: [44, -26], droop: [-8, 34], sweep: [14, 58], heave: 0.07 };
export const BAT: Species = { arm: 0.42, hand: 0.6, raised: [52, -38], droop: [-6, 42], sweep: [10, 66], heave: 0.1 };

export const FRAMES = 24;
// The share of a beat spent going down.
const DOWN = 0.54;
// The hand follows the arm by this much of a beat.
const LAG = 0.11;
// A beat starts part way down, spread: how a gliding bird holds its wings.
const START = 0.46;

// From 1 at the top of the beat to 0 at the bottom and back.
function height(t: number): number {
  const at = fract(t);
  const half = at < DOWN ? at / DOWN : 1 + (at - DOWN) / (1 - DOWN);
  return (1 + Math.cos(Math.PI * half)) / 2;
}
// 0 spread to 1 folded, the most of it half way up.
function folding(t: number): number {
  const at = fract(t);
  return at < DOWN ? 0 : Math.sin(Math.PI * smooth((at - DOWN) / (1 - DOWN)));
}

type Wing = { shoulder: Spot; wrist: Spot; tip: Spot; twist: number };

const SHOULDER: Spot = { f: 0.1, u: 0.03, o: 0.07 };
const reach = (length: number, raised: number, swept: number): Spot => ({
  f: -length * Math.sin(rad(swept)) * Math.cos(rad(raised)), u: length * Math.sin(rad(raised)), o: length * Math.cos(rad(swept)) * Math.cos(rad(raised)),
});

// The far wing's bones at a share t of a beat; the near one's are the same
// the other way out.
export function wingAt(s: Species, t: number): Wing {
  const at = t + START;
  const raised = mix(s.raised[1], s.raised[0], height(at));
  const folded = folding(at);
  // The arm draws forward a little as the hand folds back.
  const wrist = add(SHOULDER, reach(s.arm, raised, mix(-6, -20, folded)));
  // Late to follow, the hand is still high as the arm goes down, and low as it comes up.
  const late = mix(s.raised[1], s.raised[0], height(at - LAG));
  const tip = add(wrist, reach(s.hand, late - mix(s.droop[0], s.droop[1], folded), mix(s.sweep[0], s.sweep[1], folded)));
  return { shoulder: SHOULDER, wrist, tip, twist: mix(16, -14, folded) };
}
// Lowest as the wings push down through the middle of their beat.
const heaveAt = (s: Species, t: number) => -s.heave * Math.cos(2 * Math.PI * (t + START - DOWN / 2));

// Seen from this far round toward its tail, and this far below.
const ROUND = 34;
const BELOW = 24;
function seen(p: Spot): Point {
  const away = p.o * Math.cos(rad(ROUND)) - p.f * Math.sin(rad(ROUND));
  return { x: p.f * Math.cos(rad(ROUND)) + p.o * Math.sin(rad(ROUND)), y: -(p.u * Math.cos(rad(BELOW)) - away * Math.sin(rad(BELOW))) };
}

type Shape = readonly Point[];
const area = (s: Shape) => s.reduce((sum, p, i) => { const q = s[(i + 1) % s.length]; return sum + p.x * q.y - q.x * p.y; }, 0);
// All wound the same way, so where two overlap neither cuts a hole.
const wound = (s: Shape): Shape => (area(s) < 0 ? [...s].reverse() : s);

const behind = (p: Spot, chord: number, twist: number): Spot => ({ f: p.f - chord * Math.cos(rad(twist)), u: p.u + chord * Math.sin(rad(twist)), o: p.o });
const across = (p: Spot, side: 1 | -1): Spot => ({ ...p, o: side * p.o });

function feathered({ shoulder, wrist, tip, twist }: Wing): Spot[][] {
  const root = behind(shoulder, 0.3, twist / 2), elbow = behind(wrist, 0.27, twist);
  const bow = add(between(wrist, tip, 0.45), { f: 0.035, u: 0, o: 0 });
  return [[shoulder, wrist, elbow, root], [wrist, bow, tip, behind(between(wrist, tip, 0.8), 0.1, twist), behind(between(wrist, tip, 0.42), 0.21, twist), elbow]];
}
// Skin on three long fingers, hollow between each and the next.
function skinned({ shoulder, wrist, tip, twist }: Wing): Spot[][] {
  const root = behind(shoulder, 0.42, twist / 2);
  const second = behind(between(wrist, tip, 0.62), 0.3, twist), third = behind(between(wrist, tip, 0.12), 0.4, twist);
  const hollow = (a: Spot, b: Spot) => { const m = between(a, b, 0.5); return between(m, wrist, 0.26); };
  return [[shoulder, wrist, third, hollow(third, root), root], [wrist, add(between(wrist, tip, 0.5), { f: 0.03, u: 0, o: 0 }), tip, hollow(tip, second), second, hollow(second, third), third]];
}

// Along the body: how far forward, and how thick.
type Body = readonly (readonly [f: number, r: number])[];
const BIRD_BODY: Body = [[0.46, 0], [0.37, 0.035], [0.3, 0.068], [0.2, 0.07], [0.04, 0.1], [-0.16, 0.08], [-0.32, 0.035]];
const BAT_BODY: Body = [[0.32, 0], [0.27, 0.06], [0.2, 0.08], [0.06, 0.09], [-0.14, 0.085], [-0.28, 0.02]];
const trunk = (body: Body): Shape => {
  const [head, tail] = [seen({ f: 1, u: 0, o: 0 }), seen({ f: 0, u: 0, o: 0 })];
  const long = Math.hypot(head.x, head.y);
  const side = { x: -(head.y - tail.y) / long, y: (head.x - tail.x) / long };
  const edge = (way: 1 | -1) => body.map(([f, r]) => { const p = seen({ f, u: 0, o: 0 }); return { x: p.x + way * r * side.x, y: p.y + way * r * side.y }; });
  return [...edge(1), ...edge(-1).reverse()];
};
const flat = (...spots: readonly (readonly [f: number, u: number, o: number])[]): Shape => spots.map(([f, u, o]) => seen({ f, u, o }));

const BIRD_REST: readonly Shape[] = [trunk(BIRD_BODY), flat([-0.26, 0, -0.035], [-0.58, 0, -0.12], [-0.54, 0, 0], [-0.58, 0, 0.12], [-0.26, 0, 0.035])];
const BAT_REST: readonly Shape[] = [trunk(BAT_BODY), flat([0.24, 0.03, -0.05], [0.29, 0.19, -0.08], [0.17, 0.05, -0.03]), flat([0.24, 0.03, 0.05], [0.29, 0.19, 0.08], [0.17, 0.05, 0.03])];

// Everything drawn at a share t of a beat, round the middle of the body.
export function shapesAt(s: Species, t: number): Shape[] {
  const wing = wingAt(s, t);
  const panels = s === BAT ? skinned(wing) : feathered(wing);
  const wings = ([1, -1] as const).flatMap((side) => panels.map((panel) => panel.map((p) => seen(across(p, side)))));
  const lift = -heaveAt(s, t);
  return [...wings, ...(s === BAT ? BAT_REST : BIRD_REST)].map((shape) => wound(shape).map((p) => ({ x: p.x, y: p.y + lift })));
}

// One frame's box, in wings, and where in it the body's middle is.
export const CELL = { width: 1.5, height: 2.1, x: 0.78, y: 1.16 };

const to3 = (v: number) => Number(v.toFixed(3));
// One beat, its frames side by side, and the first again at the end, so a
// wing can stop there as well as start.
export const strip = (s: Species): string => Array.from({ length: FRAMES + 1 }, (_, i) =>
  shapesAt(s, i / FRAMES).map((shape) => `M${shape.map((p) => `${to3(p.x + CELL.x + i * CELL.width)} ${to3(p.y + CELL.y)}`).join('L')}Z`).join('')).join('');
