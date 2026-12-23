import type { Box } from '../box';
import type { PageMap } from '../floors';
import { apart, clamp, mixPoint, smooth } from '../math';
import type { Point } from '../pointer';
import { between, type Rand } from '../seed';
import { FOOTWORK } from './bee-rig';
import { onPage, perchSpot, type Flower, type Spot } from './flowers';
import { boxAt, FOOTPRINTS, type Pose } from './footprints';
import { along, originOf, placeRoute, type Frame, type Route } from './route';

// What a bee is at any moment, where that puts it on the page, and what the
// drawing is told of it. Every place is held by a frame (a ledge, or the
// rail), so a bee rides with its card on scroll.

export type Mode = 'perch' | 'crawl' | 'shiver' | 'takeoff' | 'hover' | 'fly' | 'approach' | 'land' | 'dodge' | 'bonk' | 'bounce' | 'leave' | 'away';

// On its bell, wings folded; and on or coming down onto its flower.
export const ON_BELL: ReadonlySet<Mode> = new Set(['perch', 'shiver', 'crawl']);

export const AT_FLOWER: ReadonlySet<Mode> = new Set([...ON_BELL, 'land', 'approach']);

// Why it is flying.
export type Purpose = 'visit' | 'dodge' | 'bonk' | 'leave' | 'enter';

export type Flight = {
  frame: Frame;
  // Held by the frame.
  route: Route;
  // How far along it has flown, and how fast it is going (px/s).
  s: number;
  v: number;
  purpose: Purpose;
  start: number;
};

// A wall it is flying at: where its head will touch (held by the wall's
// card) and which way it faces.
type Bonk = { contact: Spot; dir: 1 | -1 };

export type Bee = {
  id: number;
  // Its own timings and bumbling, so no two keep time.
  seed: number;
  mode: Mode;
  since: number;
  // When a timed mode ends.
  until: number;
  // Where it is (its thorax), or where a timed move set off from; and
  // where a timed move ends.
  at: Spot;
  to: Spot | null;
  dir: 1 | -1;
  // The flower it is on or going to, the bell, and how many bells of it
  // it has visited.
  flower: string | null;
  bell: number;
  visited: number;
  flight: Flight | null;
  bonk: Bonk | null;
  // A dodge waiting on its takeoff, and where the cursor was; after a
  // dodge, where the cursor was, to choose a flower away from.
  startled: Point | null;
  fled: Point | null;
  // When it may dodge again; when it began to look for a way it could not
  // find; and which way it last travelled.
  calm: number;
  stuck: number;
  heading: Point | null;
  // Fading in or out (enter, a leave with no way out).
  fade: { from: number; to: number; at: number } | null;
  // Never yet placed: the page had no flower for it when the group was
  // made (still loading, say), so it is put on one as soon as there is.
  unplaced?: boolean;
  // Perched after crawling to its bell, how far that crawl went (px), so
  // its feet settle from where the crawl set them down.
  crawled?: number;
};

export const TAKEOFF = 250;
export const CRUISE = 70;
export const STEP = 250;
export const PAUSE = 100;
const AWAY = [3000, 8000] as const;
export const FADE = 300;

// What a mode looks like, for its footprint.
function poseOf(b: Bee, now: number, page?: PageMap): Pose {
  switch (b.mode) {
    case 'perch': case 'shiver': return 'perch';
    case 'crawl': return 'crawl';
    case 'land': return 'land';
    case 'fly': case 'dodge': case 'leave': return 'fly';
    case 'bounce': return 'bonk';
    case 'bonk': return page && headGap(b, page, now) < 4 ? 'bonk' : 'fly';
    default: return 'hover';
  }
}

// How far its head still is from the wall on a bonk's dash.
function headGap(b: Bee, page: PageMap, now: number): number {
  const here = where(b, page, now), contact = b.bonk && onPage(page, b.bonk.contact);
  return here && contact ? Math.abs(contact.x - here.x) : Infinity;
}

// The bumbling across a route: seeded, bounded by 3.2px, faded in and out
// over its first and last 24px so a route starts and ends where it says.
function wobble(seed: number, t: number): number {
  const a = seed * 1.7, b = seed * 3.1;
  return clamp(2 * (Math.sin(2 * Math.PI * 1.3 * t + a) + 0.6 * Math.sin(2 * Math.PI * 2.9 * t + b)), -3.2, 3.2);
}

function flightPoint(b: Bee, f: Flight, page: PageMap, now: number): Point | null {
  const o = originOf(page, f.frame);
  if (!o) return null;
  const route = placeRoute(f.route, o);
  const { p, dx, dy } = along(route, f.s);
  if (f.purpose === 'dodge') return p;
  const len = Math.hypot(dx, dy) || 1;
  const fade = smooth(f.s / 24) * smooth((route.length - f.s) / 24);
  const w = wobble(b.seed, (now - f.start) / 1000) * fade;
  return { x: p.x - (dy / len) * w, y: p.y + (dx / len) * w };
}

// Where its thorax is now, on the page; null when it is away or its frame
// has gone.
export function where(b: Bee, page: PageMap, now: number): Point | null {
  if (b.mode === 'away') return null;
  if (b.flight) return flightPoint(b, b.flight, page, now);
  const at = onPage(page, b.at);
  const to = b.to && onPage(page, b.to);
  if (!at) return null;
  if (!to) return at;
  const t = (now - b.since) / Math.max(1, b.until - b.since);
  switch (b.mode) {
    case 'crawl': return mixPoint(at, to, smooth(crawlProgress(b, now)));
    case 'takeoff': return mixPoint(at, to, smooth(t));
    case 'land': return mixPoint(at, to, smooth(t));
    case 'bonk': return mixPoint(at, to, clamp(t, 0, 1));
    // Out, easing to a stop.
    case 'bounce': return mixPoint(at, to, 1 - (1 - clamp(t, 0, 1)) ** 2);
    case 'approach': return mixPoint(at, to, braking(now - b.since));
    default: return at;
  }
}

// How far it has crawled along its way to the next bell, eased as where()
// eases it, so each foot stays where it was set down; and how far the
// whole crawl goes.
function crawling(b: Bee, page: PageMap, now: number): { walked: number; length: number } | null {
  const at = onPage(page, b.at);
  const to = b.to && onPage(page, b.to);
  if (b.mode !== 'crawl' || !at || !to) return null;
  const length = apart(at, to);
  return { walked: length * smooth(crawlProgress(b, now)), length };
}

// How far through its crawl it has moved, 0 to 1: still while its feet
// step from its stance into the crawl's (bee-rig.ts's FOOTWORK), then on.
const crawlProgress = (b: Bee, now: number) => clamp((now - b.since - FOOTWORK) / Math.max(1, b.until - b.since - FOOTWORK), 0, 1);

// Two braking steps: most of the way, a breath, then the rest.
function braking(ms: number): number {
  if (ms < STEP) return 0.65 * (1 - (1 - ms / STEP) ** 2);
  if (ms < STEP + PAUSE) return 0.65;
  return 0.65 + 0.35 * (1 - (1 - clamp((ms - STEP - PAUSE) / STEP, 0, 1)) ** 2);
}

// The box it takes up now.
export function boxOf(b: Bee, page: PageMap, now: number): Box | null {
  const p = where(b, page, now);
  return p && boxAt(p, FOOTPRINTS[poseOf(b, now, page)], b.dir);
}

const self = (id: number) => ({ id, seed: id * 7 + 3 });

// Perched on bell i of a flower from now, restless after `rest` ms.
export function perchOn(base: Pick<Bee, 'id' | 'seed'> & Partial<Bee>, f: Flower, i: number, now: number, rest: number, dir: 1 | -1, visited = 1): Bee {
  return {
    calm: now, stuck: -Infinity, heading: null, startled: null, fled: null, fade: null, bonk: null, ...base,
    mode: 'perch', since: now, until: now + rest, at: perchSpot(f, i), to: null, dir, flower: f.key, bell: i, visited, flight: null, crawled: 0,
  };
}

// A new bee perched on a flower, restless after a while.
export function placedBee(id: number, f: Flower, now: number, rest: number, dir: 1 | -1): Bee {
  return perchOn(self(id), f, 0, now, rest, dir);
}

// Away, coming back after a while.
export function awayBee(base: Pick<Bee, 'id' | 'seed'> & Partial<Bee>, now: number, rand: Rand): Bee {
  return {
    calm: now, stuck: -Infinity, heading: null, startled: null, fled: null, bonk: null, ...base,
    mode: 'away', since: now, until: now + between(rand, ...AWAY), at: { frame: 'rail', x: 0, y: 0 }, to: null,
    dir: 1, flower: null, bell: 0, visited: 0, flight: null, fade: null,
  };
}

export const timed = (b: Bee, mode: Mode, now: number, ms: number, to: Spot | null = null): Bee => ({ ...b, mode, since: now, until: now + ms, to });
export const hoverHere = (b: Bee, at: Spot, now: number, ms: number): Bee => ({ ...b, mode: 'hover', since: now, until: now + ms, at, to: null, flight: null });

// How visible it is: fading in or out over FADE ms.
function opacityOf(b: Bee, now: number): number {
  if (b.mode === 'away') return 0;
  if (!b.fade) return 1;
  const t = clamp((now - b.fade.at) / FADE, 0, 1);
  return b.fade.from + (b.fade.to - b.fade.from) * t;
}

// What the drawing needs: where, which way, its pose, how fast it is going,
// how far it has crawled (and how far the crawl goes, or went, perched
// after one: how long since), how far its wings are going (0 folded to 1
// beating), how long since a bonk knocked it back, how visible it is, and
// the flower and bell it is on (which dips under it). Seen from the side, a
// bee banking into a turn shows nothing a page can draw, so it does not.
export type BeeView = Point & {
  dir: 1 | -1; pose: Pose; mode: Mode; speed: number; walked: number; crawl?: { length: number; since?: number }; wings: number; knocked?: number; opacity: number;
  on: { flower: string; bell: number } | null;
};

// Warming up, the body trembles this much (px) at this rate, the wings still.
const TREMBLE = 0.2;

const TREMBLE_HZ = 25;

// Knocked off a wall, the blur dims to half for a moment.
const DIM = 120;

export function beeView(b: Bee, page: PageMap, now: number): BeeView | null {
  const p = where(b, page, now);
  if (!p) return null;
  const f = b.flight;
  const since = now - b.since;
  const speed = f ? f.v : b.mode === 'bonk' ? CRUISE : 0;
  const on = ON_BELL.has(b.mode) && b.flower ? { flower: b.flower, bell: b.bell } : null;
  const wings = on ? 0 : b.mode === 'takeoff' ? clamp(since / TAKEOFF, 0, 1) : b.mode === 'bounce' && since < DIM ? 0.5 : 1;
  const crawl = crawling(b, page, now);
  // Setting off on a crawl its feet step into it; perched after one, they
  // settle from where the crawl left them.
  const crawled = crawl ? { length: crawl.length, since } : b.mode === 'perch' && b.crawled ? { length: b.crawled, since } : null;
  const tremble = b.mode === 'shiver' ? TREMBLE * Math.sin((2 * Math.PI * TREMBLE_HZ * since) / 1000) : 0;
  return {
    x: p.x + tremble, y: p.y, dir: b.dir, pose: poseOf(b, now, page), mode: b.mode, speed,
    walked: crawl?.walked ?? 0, ...(crawled ? { crawl: crawled } : {}), wings,
    ...(b.mode === 'bounce' ? { knocked: since } : {}), opacity: opacityOf(b, now), on,
  };
}
