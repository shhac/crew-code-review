import type { Box } from '../box';
import type { PageMap } from '../floors';
import { apart, clamp, facingFrom, mixPoint } from '../math';
import type { Cursor, Point } from '../pointer';
import { between, type Rand } from '../seed';
import { hoverHere, timed, where, CRUISE, FADE, PAUSE, STEP, type Bee, type Flight, type Mode, type Purpose } from './bee-state';
import { clear, type BeeAir } from './beeair';
import type { WallSide } from './bonks';
import { approaches, frameAt, hoverSpot, onPage, SHELF_KEY, visitable, type Flower, type Spot } from './flowers';
import { boxAt, CONTACT, FOOTPRINTS } from './footprints';
import { flyReach, holdRoute, originOf, plan, routeOf, type Frame, type Route } from './route';

// Where a bee goes next, and the way there: another flower, a dart from a
// cursor, a wall to fly into, off the page and back. Each is given the bee
// and answers with it set off, or null where there is no clear way.

// What each flight is drawn as.
const MODE_OF: Record<Purpose, Mode> = { visit: 'fly', dodge: 'dodge', bonk: 'fly', leave: 'leave', enter: 'fly' };

// Timings in ms, speeds in px/s, per the note's state table.
export const AFTER_DODGE = 300;
const ARRIVE = 25;
const ACCEL = 140;
const BRAKE = 110;
const BRAKING = 2 * STEP + PAUSE;
const SETTLE = [200, 500] as const;
const DODGE_SPEED = 140;
const DODGE_ACCEL = 700;
const DART = [30, 40] as const;
const CALM = 800;
const MOVING = 120;

// The last stretch at a wall is flown level and straight, as long as there
// is room for: 30px, or less where the air beside the wall is narrower.
const LEADS = [30, 24, 18, 12] as const;

// A still cursor is kept this far from a route.
const STILL_CLEAR = 40;

// Choosing: near flowers first, and the way it was already going.
const NEAR = 80;
const AHEAD = 1.5;
const TRIES = 5;

const towards = (v: number, target: number, rate: number, dt: number) => (v < target ? Math.min(target, v + rate * dt) : Math.max(target, v - rate * dt));

// How each flight is flown: the speed it sets off at and cruises at, the
// speed it arrives at, and how hard it speeds up and slows down. A dodge
// darts and stops short; a bonk is flown at the wall at its cruise.
type Profile = { start: number; top: number; end: number; rate: number; brake: number };
const FLOWN: Profile = { start: 0, top: CRUISE, end: ARRIVE, rate: ACCEL, brake: BRAKE };
const PROFILE: Record<Purpose, Profile> = {
  visit: FLOWN, enter: FLOWN, leave: FLOWN,
  dodge: { start: 40, top: DODGE_SPEED, end: 40, rate: DODGE_ACCEL, brake: DODGE_ACCEL },
  bonk: { ...FLOWN, end: CRUISE },
};

// A bee's flowers by key.
export type Flowers = ReadonlyMap<string, Flower>;

// What a bee needs to know to take a step: the air, the flowers, those the
// others have claimed, the others' boxes it must keep clear of (grown by
// the spacing), the cursor, and what the group allows it.
export type Context = {
  air: BeeAir;
  flowers: Flowers;
  claimed: ReadonlySet<string>;
  others: readonly Box[];
  cursor: Cursor | null;
  bonks: readonly WallSide[];
  mayBonk: boolean;
  // A test's cue (`?theme-cue=`): a bonk at the next choice, or the shelf
  // first among the flowers, any other left after half a second.
  cue?: Cue;
  mayDodge: boolean;
};

export type Cue = 'bonk' | 'shelf' | null;
export const moving = (cursor: Cursor | null, now: number) => !!cursor && now - cursor.at < MOVING;
const still = (cursor: Cursor | null, now: number) => !!cursor && now - cursor.at >= MOVING;

// A cursor at rest, kept clear of by a route.
const restingCursor = (cursor: Cursor | null, now: number): Box[] => (still(cursor, now) && cursor
  ? [{ left: cursor.x - STILL_CLEAR, right: cursor.x + STILL_CLEAR, top: cursor.y - STILL_CLEAR, bottom: cursor.y + STILL_CLEAR }]
  : []);

// Off on a flight held by a frame.
function flyOff(b: Bee, air: BeeAir, route: Route, frame: Frame, purpose: Purpose, now: number): Bee | null {
  const o = originOf(air.page, frame);
  if (!o) return null;
  const end = route.curves.at(-1)?.to, first = route.curves[0]?.from;
  const dir = end && first ? facingFrom(end.x - first.x, 1, b.dir) : b.dir;
  return { ...b, mode: MODE_OF[purpose], since: now, until: Infinity, to: null, dir, flight: { frame, route: holdRoute(route, o), s: 0, v: PROFILE[purpose].start, purpose, start: now } };
}

// What a lift off from a to b sweeps: the hover footprint at both ends and
// everything between.
export function liftBox(a: Point, c: Point, dir: 1 | -1): Box {
  const x = boxAt(a, FOOTPRINTS.hover, dir), y = boxAt(c, FOOTPRINTS.hover, dir);
  return { left: Math.min(x.left, y.left), right: Math.max(x.right, y.right), top: Math.min(x.top, y.top), bottom: Math.max(x.bottom, y.bottom) };
}

// Off to another flower: among those visitable and unclaimed, near ones
// and those the way it was going more likely, a few tried in a weighted
// random order until one has a clear way in. avoid: a point to fly away
// from (a cursor it dodged).
export function visitFrom(b: Bee, ctx: Context, here: Point, now: number, rand: Rand, avoid: Point | null): Bee | null {
  const page = ctx.air.page;
  const candidates = [...ctx.flowers.values()].flatMap((f) => {
    if (f.key === b.flower || ctx.claimed.has(f.key) || !visitable(ctx.air, f, ctx.others)) return [];
    const p = onPage(page, hoverSpot(f, 0));
    if (!p) return [];
    const d = { x: p.x - here.x, y: p.y - here.y };
    if (avoid && d.x * (avoid.x - here.x) + d.y * (avoid.y - here.y) > 0) return [];
    const h = b.heading;
    const cos = h ? (d.x * h.x + d.y * h.y) / ((Math.hypot(d.x, d.y) || 1) * (Math.hypot(h.x, h.y) || 1)) : 0;
    return [{ f, w: (1 / (apart(p, here) + NEAR)) * (cos >= 0.5 ? AHEAD : 1) }];
  });
  const shelfFirst = (x: { f: Flower }) => (ctx.cue === 'shelf' && x.f.key === SHELF_KEY ? 0 : 1);
  const order = weightedOrder(candidates, rand).sort((x, y) => shelfFirst(x) - shelfFirst(y)).slice(0, TRIES);
  const also = [...ctx.others, ...restingCursor(ctx.cursor, now)];
  for (const { f } of order) {
    const sides = approaches(ctx.air, f, 0, also).sort((x, y) => apart(onPage(page, x) ?? here, here) - apart(onPage(page, y) ?? here, here));
    for (const side of sides) {
      const to = onPage(page, side), over = onPage(page, hoverSpot(f, 0));
      if (!to || !over) continue;
      const route = plan(ctx.air, here, to, { also, into: { x: (over.x - to.x) * 2, y: 0 } });
      const going = route && flyOff({ ...b, flower: f.key, bell: 0, visited: 0 }, ctx.air, route, f.frame, 'visit', now);
      if (going) return { ...going, heading: { x: to.x - here.x, y: to.y - here.y } };
    }
  }
  return null;
}

// Items in a random order, each drawn with a chance in proportion to its
// weight from those left.
function weightedOrder<T extends { w: number }>(items: readonly T[], rand: Rand): T[] {
  return items.map((it) => ({ it, k: -Math.log(Math.max(1e-9, rand())) / it.w })).sort((a, c) => a.k - c.k).map((x) => x.it);
}

// A dart away from a cursor: eight ways, the one most directly away first,
// to a spot 30 to 40px off whose way there is clear. None: it holds where
// it is, hovering, which is always in air.
export function dodge(b: Bee, ctx: Context, now: number, cursor: Point): Bee {
  const page = ctx.air.page;
  const here = where(b, page, now);
  const calmed = { ...b, calm: now + CALM, bonk: null, startled: null, fled: cursor };
  if (!here) return calmed;
  const away = Math.atan2(here.y - cursor.y, here.x - cursor.x);
  const turns = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => away + (k * Math.PI) / 4);
  const reach = DART[0] + (DART[1] - DART[0]) * ((b.seed * 0.37) % 1);
  for (const a of turns) {
    const to = { x: here.x + Math.cos(a) * reach, y: here.y + Math.sin(a) * reach };
    const curve = { from: here, c1: mixPoint(here, to, 1 / 3), c2: mixPoint(here, to, 2 / 3), to };
    const route = routeOf([curve]);
    const box = liftBox(here, to, b.dir);
    const hold = frameAt(ctx.air, to);
    if (!hold || !clear(ctx.air, { left: box.left - 3, right: box.right + 3, top: box.top - 3, bottom: box.bottom + 3 }, { also: ctx.others, view: true })) continue;
    const off = flyOff({ ...calmed, flower: null }, ctx.air, route, hold.frame, 'dodge', now);
    if (off) return { ...off, heading: { x: to.x - cursor.x, y: to.y - cursor.y } };
  }
  const held = frameAt(ctx.air, here);
  return held ? hoverHere({ ...calmed, flower: null, flight: null }, held, now, AFTER_DODGE) : calmed;
}

// A bonk: a wall run in view with room for the bonk and its bounce, its
// height the nearest to the bee's own, and a clear way to a spot LEAD px in
// front of it, from which the last stretch is flown level and straight.
export function bonkFrom(b: Bee, ctx: Context, here: Point, now: number): Bee | null {
  const page = ctx.air.page;
  const fp = FOOTPRINTS.bonk;
  const options = ctx.bonks.flatMap((w) => {
    const o = originOf(page, w.floor);
    if (!o) return [];
    return w.runs.flatMap((r) => {
      const lo = w.top + r.lo - 2 + fp.up, hi = w.top + r.hi + 2 - fp.down;
      if (hi < lo) return [];
      const y = clamp(here.y, lo, hi);
      const contact = { x: w.x + w.side * CONTACT, y };
      const lead = LEADS.map((d) => ({ x: contact.x + w.side * d, y })).find((p) => clear(ctx.air, flyReach(p), { view: true }));
      return lead ? [{ w, o, contact, lead, d: apart(lead, here) }] : [];
    });
  }).sort((x, y) => x.d - y.d).slice(0, 3);
  const also = [...ctx.others, ...restingCursor(ctx.cursor, now)];
  for (const { w, o, contact, lead } of options) {
    const dir = w.side === 1 ? -1 : 1;
    const route = plan(ctx.air, here, lead, { also, into: { x: dir * 40, y: 0 } });
    const off = route && flyOff(b, ctx.air, route, w.floor, 'bonk', now);
    if (off) return { ...off, flower: null, bonk: { contact: { frame: w.floor, x: contact.x - o.x, y: contact.y - o.y }, dir } };
  }
  return null;
}

// A step along a flight: speeding up to its cruise, and slowing in time to
// arrive at its end speed.
export function speedOn(f: Flight, dt: number): Flight {
  const { top, end, rate, brake } = PROFILE[f.purpose];
  const target = Math.min(top, Math.sqrt(end * end + 2 * brake * Math.max(0, f.route.length - f.s)));
  const v = towards(f.v, target, rate, dt / 1000);
  return { ...f, s: Math.min(f.route.length, f.s + (v * dt) / 1000), v };
}

// Beside a flower: braking in to land on its first bell.
export function approach(b: Bee, spot: Spot, flower: Flower, page: PageMap, now: number, rand: Rand): Bee {
  const over = hoverSpot(flower, 0);
  const from = onPage(page, spot), to = onPage(page, over);
  const dir = from && to ? facingFrom(to.x - from.x, 1, b.dir) : b.dir;
  return { ...timed({ ...b, at: spot, flight: null, dir }, 'approach', now, BRAKING + between(rand, ...SETTLE), over), flower: flower.key, bell: 0, visited: 1 };
}

// Nowhere to go: out of the window through the top or the bottom, along
// the nearer of main's margins if a way exists, else it fades where it is.
export function leave(b: Bee, ctx: Context, here: Point, now: number): Bee {
  const page = ctx.air.page;
  const main = page.main;
  const exits = main ? [here.x, main.left + 30, main.right - 30].flatMap((x) => [{ x, y: -40 }, { x, y: page.height + 40 }]) : [];
  const also = [...ctx.others, ...restingCursor(ctx.cursor, now)];
  for (const out of exits.sort((p, q) => apart(p, here) - apart(q, here)).slice(0, 4)) {
    const route = plan(ctx.air, here, out, { also });
    const frame = frameAt(ctx.air, here);
    const off = route && frame && flyOff({ ...b, flower: null }, ctx.air, route, frame.frame, 'leave', now);
    if (off) return off;
  }
  return { ...timed({ ...b, flower: null, flight: null }, 'leave', now, FADE), fade: { from: 1, to: 0, at: now } };
}

// Away: after its time, and once there is a flower to come to, it flies in
// from beyond the window's edge nearest the flower; with no way in from
// there, it fades in beside the flower instead, and lands on it as if it
// had flown in.
export function comeBack(b: Bee, ctx: Context, now: number, rand: Rand): Bee {
  if (now < b.until) return b;
  const page = ctx.air.page;
  const open = [...ctx.flowers.values()].filter((f) => !ctx.claimed.has(f.key) && visitable(ctx.air, f, ctx.others));
  const f = open.sort((x, y) => (onPage(page, hoverSpot(x, 0))?.y ?? 0) - (onPage(page, hoverSpot(y, 0))?.y ?? 0))[Math.floor(rand() * open.length)];
  if (!f) return { ...b, until: now + 1000 };
  const side = approaches(ctx.air, f, 0, ctx.others)[0];
  const to = side && onPage(page, side);
  if (!side || !to) return { ...b, until: now + 1000 };
  const starts = [{ x: to.x, y: to.y < page.height / 2 ? -40 : page.height + 40 }, { x: to.x, y: to.y < page.height / 2 ? page.height + 40 : -40 }];
  const also = [...ctx.others, ...restingCursor(ctx.cursor, now)];
  for (const from of starts) {
    const over = onPage(page, hoverSpot(f, 0));
    const route = plan(ctx.air, from, to, { also, into: over ? { x: (over.x - to.x) * 2, y: 0 } : undefined });
    const off = route && flyOff({ ...b, flower: f.key, bell: 0, visited: 0, fade: null }, ctx.air, route, f.frame, 'enter', now);
    if (off) return off;
  }
  return { ...approach(b, side, f, page, now, rand), fade: { from: 0, to: 1, at: now } };
}
