import type { PageMap } from '../floors';
import { apart, clamp01 } from '../math';
import { between } from '../seed';
import type { Point, Segment } from '../pointer';
import { choosePerch, type Perch } from './perch';
import { arcPoint, clearArc, clearFlight, flightRoute, routeFacing, routeLength, routePoint, routeTilt, type FlightCurve } from './flight-route';
export type Scene = PageMap;
// The room a bird standing still takes: either way from its feet, and up.
export const STANDING = { half: 30, tall: 37 };
const FLYING = { half: 35, tall: 59 };
export type Action = { from: Point; to: Point; target: Perch; start: number; duration: number; rise: number; kind: 'hop' | 'flight'; route?: FlightCurve[] };
export type Bird = { perch: Perch | null; action: Action | null; restUntil: number; flightAt: number; cooldown: number; nearAt: number; alert: boolean; escapeHops: number;
  // Where along the page it is hopping to, come to see something.
  keen?: number | null };
export const position = (p: Perch, scene: Scene): Point => ({ x: scene.floors.get(p.floor)!.left + p.x, y: scene.floors.get(p.floor)!.y });
function perchCandidates(s: Scene): Perch[] {
  const candidates: Perch[] = [];
  for (const [floor, f] of s.floors) {
    if (![f.left, f.right].every(Number.isFinite)) continue;
    const left = Math.max(35, 35 - f.left), right = Math.min(f.right - f.left - 35, s.width - 35 - f.left);
    const offsets = [left, right];
    // Include exact pocket boundaries: a coarse grid can miss the only spot
    // beside heading text or the other robin on a narrow mobile ledge.
    for (const obstacle of s.obstacles) {
      if (obstacle.top >= f.y || obstacle.bottom <= f.y - STANDING.tall) continue;
      for (const x of [obstacle.left - STANDING.half - f.left, obstacle.right + STANDING.half - f.left]) {
        if (x >= left && x <= right) offsets.push(x);
      }
    }
    for (let x = left + 30; x < right; x += 30) offsets.push(x);
    for (const x of offsets) {
      const p: Perch = { floor, x, dir: x <= (left + right) / 2 ? 1 : -1 };
      if (choosePerch(s.floors, s.width, s.height, p) === p
        && safeRoute(position(p, s), position(p, s), 0, s, 'perch')) candidates.push(p);
    }
  }
  return candidates;
}
export function safePerch(s: Scene, previous: Perch | null = null): Perch | null {
  if (previous && choosePerch(s.floors, s.width, s.height, previous) === previous
    && safeRoute(position(previous, s), position(previous, s), 0, s, 'perch')) return previous;
  return perchCandidates(s)[0] ?? null;
}
const restFrom = (now: number, rand: () => number) => now + between(rand, 9000, 13000);
const nextFlightFrom = (now: number, rand: () => number) => now + between(rand, 12000, 20000);
export function createBird(scene: Scene, now: number, rand: () => number): Bird {
  // Leave enough time for the resting peck to finish before ordinary movement.
  return { perch: safePerch(scene), action: null, restUntil: restFrom(now, rand), flightAt: nextFlightFrom(now, rand), cooldown: -Infinity, nearAt: -Infinity, alert: false, escapeHops: 0 };
}
// Of a hop, how far through it leaves the ledge, crouched to spring, and is
// down again to take up the landing (parts-pose.ts's hop).
const HOP = { off: .3, down: .74 };
export function birdPose(b: Bird, scene: Scene, now: number): (Point & { dir: 1 | -1; rotation: number; pose: 'perch' | 'alert' | 'flight' }) | null {
  if (!b.perch || !scene.floors.has(b.perch.floor)) return null;
  const a = b.action;
  const t = a ? clamp01((now - a.start) / a.duration) : 0;
  const p = a ? a.route ? routePoint(a.route, t) : arcPoint(a, clamp01((t - HOP.off) / (HOP.down - HOP.off))) : position(b.perch, scene);
  const dir = a?.route ? routeFacing(a.route, t) : a?.kind === 'flight' ? a.target.dir : b.perch.dir;
  return { ...p, dir, rotation: a?.route ? routeTilt(a.route, t) : 0,
    pose: a?.kind === 'flight' ? 'flight' : b.alert && !a ? 'alert' : 'perch' };
}
export function safeRoute(from: Point, to: Point, rise: number, s: Scene, kind: 'perch' | 'hop' | 'flight' = 'flight'): boolean {
  // Pecking extends the head past the standing cell; flight adds wing clearance.
  const { half, tall } = kind === 'flight' ? FLYING : STANDING;
  return clearArc({ from, to, rise }, s, half, tall);
}
export function reconcileBird(b: Bird, s: Scene, now: number, rand: () => number): Bird {
  return { ...b, perch: safePerch(s, b.perch), action: null, keen: null, alert: false, nearAt: -Infinity, escapeHops: 0, restUntil: restFrom(now, rand) };
}
// Finding a clear way somewhere is slow, and a crowded page has a perch every
// few pixels, so a bird tries only so many places before it stays put, far
// enough apart that one being shut off says little of the next. It starts
// from another each time.
const ROUTES = { wandering: 6, escaping: 14 };
const spreadOver = <T>(all: readonly T[], most: number): T[] => {
  const every = Math.max(1, all.length / most);
  return Array.from({ length: Math.min(most, all.length) }, (_, i) => all[Math.floor(i * every)]);
};
function hopTo(from: Point, target: Perch, rise: number, s: Scene, now: number, rand: () => number): Action | null {
  const to = position(target, s);
  if (choosePerch(s.floors, s.width, s.height, target) !== target || !safeRoute(from, to, rise, s, 'hop')) return null;
  return { from, to, target, rise, start: now, duration: between(rand, 380, 480), kind: 'hop' };
}
// A flight from perch to somewhere else, another ledge if there is one; from
// a cursor, the way dir points and no nearer to it.
function planFlight(perch: Perch, dir: 1 | -1, s: Scene, now: number, rand: () => number, from: Segment | null): Action | null {
  const here = position(perch, s);
  const candidates = perchCandidates(s);
  // Rotate the choices, but always try a different ledge before this one.
  const offset = Math.max(0, Math.min(candidates.length - 1, Math.floor(between(rand, 0, candidates.length))));
  const rotated = [...candidates.slice(offset), ...candidates.slice(0, offset)];
  const ordered = [...rotated.filter(p => p.floor !== perch.floor), ...rotated.filter(p => p.floor === perch.floor)];
  const away = (p: Perch) => (position(p, s).x - here.x) * dir > 0;
  const destinations = from ? [...ordered.filter(away), ...ordered.filter(p => !away(p))] : ordered;
  const worthwhile = destinations.filter((p) => {
    const to = position(p, s);
    return apart(to, here) >= 60 && !(from && apart(to, from.to) <= apart(here, from.to));
  });
  for (const candidate of spreadOver(worthwhile, from ? ROUTES.escaping : ROUTES.wandering)) {
    const to = position(candidate, s);
    const route = flightRoute(here, to, s);
    if (!route) continue;
    return { from: here, to, target: { ...candidate, dir: routeFacing(route, 1) }, route, rise: 0, start: now,
      duration: Math.max(between(rand, 900, 1200), routeLength(route) / between(rand, 220, 280) * 1000), kind: 'flight' };
  }
  return null;
}
const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

// Whether where it is bound, and the way there, are still as they were when
// it set out.
function stillClear(a: Action, perch: Perch, s: Scene): boolean {
  if (!s.floors.has(a.target.floor) || choosePerch(s.floors, s.width, s.height, a.target) !== a.target) return false;
  if (!(a.route ? clearFlight(a.route, s) : safeRoute(a.from, a.to, a.rise, s, a.kind))) return false;
  return samePoint(position(perch, s), a.from) && samePoint(position(a.target, s), a.to);
}

// On its way somewhere: there in the end, then on again if it is keen.
function underWay(b: Bird, perch: Perch, a: Action, s: Scene, now: number, rand: () => number, cursor: Segment | null): Bird {
  if (!stillClear(a, perch, s)) return reconcileBird(b, s, now, rand);
  if (now < a.start + a.duration) return b;
  const onward = b.keen == null || cursor ? null : hopTowards({ ...b, perch: a.target }, s, now, rand, b.keen);
  return onward ?? { ...b, perch: a.target, action: null, keen: null, restUntil: restFrom(now, rand) };
}

// How near a cursor is watched, and how near sends it off.
const WATCHED = 90;
const TOO_NEAR = 48;

// Standing: watching a cursor that has come near, off if it comes nearer, and
// now and then off somewhere anyway.
function settled(b: Bird, perch: Perch, s: Scene, now: number, rand: () => number, cursor: Segment | null, flightAllowed: boolean): Bird {
  const here = position(perch, s);
  const near = cursor && { away: apart(cursor.to, here), side: cursor.to.x >= here.x ? 1 : -1 } satisfies { away: number; side: 1 | -1 };
  const calm = { ...b, alert: now - b.nearAt < 3000, escapeHops: now - b.nearAt > 5000 ? 0 : b.escapeHops };
  const next: Bird = near && near.away <= WATCHED ? { ...calm, nearAt: now, alert: true, perch: { ...perch, dir: near.side } } : calm;
  const scared = near && near.away <= TOO_NEAR && now >= b.cooldown ? near : null;
  const chased = scared !== null && next.escapeHops >= 2;
  if (!scared && (cursor || now < b.restUntil || next.alert)) return next;

  const dir: 1 | -1 = scared ? (scared.side > 0 ? -1 : 1) : rand() < 0.5 ? -1 : 1;
  const length = between(rand, 18, 32), rise = between(rand, 6, 10);
  const hop = hopTo(here, { ...perch, x: perch.x + dir * length, dir }, rise, s, now, rand);
  const flies = flightAllowed && (now >= b.flightAt || chased) && (!scared || !hop || chased);
  const action = (flies ? planFlight(perch, dir, s, now, rand, scared ? cursor : null) : null) ?? hop;
  if (!action) return { ...next, restUntil: restFrom(now, rand) };

  const off: Bird = { ...next, keen: null, action, alert: false,
    perch: { ...perch, dir: action.route ? routeFacing(action.route, 0) : dir },
    cooldown: scared ? now + action.duration + 2000 : b.cooldown };
  if (action.kind === 'flight') return { ...off, escapeHops: 0, flightAt: nextFlightFrom(now, rand) };
  return { ...off, escapeHops: scared ? next.escapeHops + 1 : 0 };
}

export function advanceBird(b: Bird, s: Scene, now: number, rand: () => number, cursor: Segment | null = null, flightAllowed = true): Bird {
  if (!b.perch) return b;
  if (!s.floors.has(b.perch.floor)) return reconcileBird(b, s, now, rand);
  if (b.action) return underWay(b, b.perch, b.action, s, now, rand, cursor);
  return settled(b, b.perch, s, now, rand, cursor, flightAllowed);
}

// One hop along its ledge towards x, stopping short of it. Null where it is
// near enough, or the way is not clear.
const SHORT_OF = 58;
function hopTowards(b: Bird, s: Scene, now: number, rand: () => number, x: number): Bird | null {
  if (!b.perch) return null;
  const here = position(b.perch, s);
  const dir = x >= here.x ? 1 : -1;
  const left = Math.abs(x - here.x) - SHORT_OF;
  if (left < 12) return null;
  const target: Perch = { ...b.perch, x: b.perch.x + dir * Math.min(left, between(rand, 20, 32)), dir };
  const action = hopTo(here, target, between(rand, 6, 10), s, now, rand);
  return action && { ...b, perch: { ...b.perch, dir }, alert: false, escapeHops: 0, keen: x, action };
}

// Something worth coming to see: a bird at rest flies to a perch near it,
// not onto it, where that brings it much closer, or hops along its ledge.
// Null where it is close enough already, or there is no clear way.
const VISIT = { nearest: 55, furthest: 220, gain: 80, tries: 4, below: 420 };
export function answer(b: Bird, s: Scene, now: number, rand: () => number, point: Point): Bird | null {
  if (!b.perch || b.action || !s.floors.has(b.perch.floor)) return null;
  const here = position(b.perch, s);
  const from = (p: Point) => apart(p, point);
  const near = perchCandidates(s)
    .map((perch) => ({ perch, to: position(perch, s) }))
    .filter(({ to }) => from(to) >= VISIT.nearest && from(to) <= VISIT.furthest && from(here) - from(to) >= VISIT.gain)
    .sort((x, y) => from(x.to) - from(y.to)).slice(0, VISIT.tries);
  for (const { perch, to } of near) {
    const route = flightRoute(here, to, s);
    if (!route) continue;
    const target: Perch = { ...perch, dir: routeFacing(route, 1) };
    const duration = Math.max(900, routeLength(route) / between(rand, 220, 280) * 1000);
    return { ...b, perch: { ...b.perch, dir: routeFacing(route, 0) }, alert: false, escapeHops: 0,
      action: { from: here, to, target, route, rise: 0, start: now, duration, kind: 'flight' }, flightAt: nextFlightFrom(now, rand) };
  }
  return Math.abs(here.x - point.x) >= VISIT.gain && Math.abs(here.y - point.y) <= VISIT.below ? hopTowards(b, s, now, rand, point.x) : null;
}
