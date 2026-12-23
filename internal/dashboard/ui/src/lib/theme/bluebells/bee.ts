import { apart, clamp, facingFrom } from '../math';
import type { Cursor, Point } from '../pointer';
import { between, type Rand } from '../seed';
import { FOOTWORK } from './bee-rig';
import { AFTER_DODGE, approach, bonkFrom, comeBack, dodge, leave, liftBox, moving, speedOn, visitFrom, type Context } from './bee-flights';
import { awayBee, CRUISE, hoverHere, perchOn, TAKEOFF, timed, where, type Bee, type Flight, type Mode } from './bee-state';
import { clear } from './beeair';
import { KNOCK_BACK } from './bonks';
import { approaches, fitsAt, lastBell, onPage, perchSpot, SHELF_KEY, spotIn, type Flower } from './flowers';
import { along } from './route';

// One bumblebee: perched on a bell, crawling up to the next, warming up,
// lifting off, hovering, bumbling to another flower along a planned route,
// braking in two steps and landing; darting out of a moving cursor's way;
// now and then flying head first into a card's side. Every place is held
// by a frame (a ledge, or the rail), so a bee rides with its card on
// scroll. Pure: the group (bees.ts) steps the bees in turn and keeps them
// apart. design-docs/bluebells/README.md has the state table and the
// airspace contract.

// Flown along a route (a leave with no way out fades instead).
const FLYING: ReadonlySet<Mode> = new Set(['fly', 'dodge', 'leave']);

// Timings in ms, speeds in px/s, per the note's state table.
const PERCH = [3000, 8000] as const;

const CRAWL_SPEED = 10;
const MAX_CRAWL = 8;
const VISITS = 3;
const SHIVER = 400;
const CUED_REST = 500;
const HOVER = [400, 1200] as const;
const DAZE = 700;
const LAND = 70;
const DODGE_REACH = 56;
const STARTLE = 40;
const BOUNCE = 180;
const STUCK = 2000;

// The cursor, if it is moving within reach and the bee may dodge, calm
// again since its last.
function startled(b: Bee, ctx: Context, here: Point | null, now: number, reach: number): Cursor | null {
  const cursor = ctx.cursor;
  return here && cursor && moving(cursor, now) && ctx.mayDodge && now >= b.calm && apart(here, cursor) < reach ? cursor : null;
}

// In the air, a moving cursor close by: a dart out of its way.
function dodgeFrom(b: Bee, ctx: Context, here: Point | null, now: number): Bee | null {
  const cursor = startled(b, ctx, here, now, DODGE_REACH);
  return cursor ? dodge(b, ctx, now, cursor) : null;
}

// One step of a bee's own. dt in ms.
export function stepBee(b: Bee, ctx: Context, now: number, dt: number, rand: Rand): Bee {
  if (b.flight && FLYING.has(b.mode)) return flyOn(b, ctx, now, dt, rand);
  const flower = b.flower ? ctx.flowers.get(b.flower) : undefined;
  switch (b.mode) {
    case 'perch': return perched(b, flower, ctx, now, rand);
    case 'crawl': {
      if (now < b.until) return b;
      const crawled = b.to ? apart(b.at, b.to) : 0;
      return { ...perchOn(b, flower ?? nowhere(b), b.bell, now, between(rand, ...PERCH), b.dir, b.visited), crawled };
    }
    case 'shiver': return now < b.until ? b : takeOff(b, flower, ctx, now, rand);
    case 'takeoff': return now < b.until ? b : hoverHere(b, b.to ?? b.at, now, between(rand, ...HOVER));
    case 'approach': return now < b.until ? b : timed({ ...b, at: b.to ?? b.at }, 'land', now, LAND, flower ? perchSpot(flower, b.bell) : null);
    case 'land': return now < b.until || !flower ? b : perchOn(b, flower, b.bell, now, between(rand, ...PERCH), b.dir, b.visited);
    case 'bonk': return now < b.until ? b : bounce(b, now);
    case 'bounce': return now < b.until ? b : hoverHere({ ...b, bonk: null }, b.to ?? b.at, now, DAZE);
    case 'away': return comeBack(b, ctx, now, rand);
    case 'leave': return now < b.until ? b : awayBee(b, now, rand);
    default: return hovering(b, ctx, now, rand);
  }
}

// A flower that has gone: the bee is put somewhere by the group's
// reconciliation, so this only keeps the types whole.
const nowhere = (b: Bee): Flower => ({ key: b.flower ?? '', frame: b.at.frame, bells: [{ x: b.at.x, y: b.at.y }], box: { left: b.at.x, right: b.at.x, top: b.at.y, bottom: b.at.y } });

// Perched: crawls up to the next bell while there is one to visit near
// enough, else warms up and goes. A moving cursor close by: straight off,
// to dodge.
function perched(b: Bee, flower: Flower | undefined, ctx: Context, now: number, rand: Rand): Bee {
  const scare = startled(b, ctx, where(b, ctx.air.page, now), now, STARTLE);
  if (scare) return takeOff({ ...b, startled: { x: scare.x, y: scare.y } }, flower, ctx, now, rand);
  // Cued to bonk, or to visit the shelf it is not on, it does not wait out
  // its time on the flower.
  const restless = (ctx.cue === 'bonk' || (ctx.cue === 'shelf' && b.flower !== SHELF_KEY)) && now - b.since >= CUED_REST;
  if (restless) return timed(b, 'shiver', now, SHIVER);
  if (now < b.until || !flower) return b;
  const next = b.bell + 1;
  const up = next <= lastBell(flower) && b.visited < VISITS ? flower.bells[next] : null;
  const from = flower.bells[b.bell];
  const gap = up && from ? apart(up, from) : Infinity;
  if (up && gap <= MAX_CRAWL && fitsAt(ctx.air, perchSpot(flower, next), 'crawl', b.dir, false, ctx.others)) {
    const dir = facingFrom(up.x - from.x, 0.5, b.dir);
    return { ...timed(b, 'crawl', now, FOOTWORK + (gap / CRAWL_SPEED) * 1000, perchSpot(flower, next)), bell: next, visited: b.visited + 1, dir };
  }
  return timed(b, 'shiver', now, SHIVER);
}

// Lifting off its bell to a spot beside the flower, the side clear of the
// others, nearest first; with none clear, it stays perched and tries again.
function takeOff(b: Bee, flower: Flower | undefined, ctx: Context, now: number, rand: Rand): Bee {
  const spots = flower ? approaches(ctx.air, flower, b.bell, ctx.others) : [];
  const page = ctx.air.page;
  const from = where(b, page, now);
  const spot = spots.find((s) => {
    const p = onPage(page, s);
    return p && from && clear(ctx.air, liftBox(from, p, b.dir), { also: ctx.others });
  });
  if (!spot) return { ...b, mode: 'perch', since: now, until: now + between(rand, 500, 1000) };
  const p = onPage(page, spot);
  const dir = p && from ? facingFrom(p.x - from.x, 1, b.dir) : b.dir;
  return { ...timed(b, 'takeoff', now, TAKEOFF, spot), dir };
}

// Hovering: a dodge first if one is waiting, then, its time up, a bonk now
// and then or another flower. With nowhere to go it hovers on, and after
// 2s leaves.
function hovering(b: Bee, ctx: Context, now: number, rand: Rand): Bee {
  const here = where(b, ctx.air.page, now);
  if (!here) return b;
  if (b.startled) return dodge({ ...b, startled: null }, ctx, now, b.startled);
  const dodged = dodgeFrom(b, ctx, here, now);
  if (dodged) return dodged;
  if (now < b.until) return b;
  const cursor = ctx.cursor;
  const stuckSince = Number.isFinite(b.stuck) ? b.stuck : now;
  const chance = ctx.cue === 'bonk' ? 1 : 1 / 8;
  const bonked = ctx.mayBonk && rand() < chance && !(cursor && apart(here, cursor) < 120) ? bonkFrom(b, ctx, here, now) : null;
  if (bonked) return bonked;
  const visit = visitFrom(b, ctx, here, now, rand, b.fled);
  if (visit) return { ...visit, stuck: -Infinity, fled: null };
  if (now - stuckSince >= STUCK) return leave(b, ctx, here, now);
  return { ...b, until: now + 500, stuck: stuckSince };
}

// The knock: 8px back from the wall, easing out, then a daze.
function bounce(b: Bee, now: number): Bee {
  const contact = b.bonk?.contact ?? b.at;
  const dir = b.bonk?.dir ?? b.dir;
  return { ...timed({ ...b, at: contact, dir }, 'bounce', now, BOUNCE, { ...contact, x: contact.x - dir * KNOCK_BACK }), flight: null };
}

// Flying on along its route; at its end, arrived.
function flyOn(b: Bee, ctx: Context, now: number, dt: number, rand: Rand): Bee {
  const f = b.flight;
  if (!f) return b;
  const dodged = b.mode === 'dodge' ? null : dodgeFrom(b, ctx, where(b, ctx.air.page, now), now);
  if (dodged) return dodged;
  const next = speedOn(f, dt);
  const flown = { ...b, flight: next, dir: facingOn(b, f, next.s) };
  return next.s < f.route.length ? flown : arrived(flown, next, ctx, now, rand);
}

// At a flight's end: a visit brakes in to land, a dodge hovers, a bonk's
// lead turns into the last straight dash at the wall, a leave goes away.
function arrived(b: Bee, f: Flight, ctx: Context, now: number, rand: Rand): Bee {
  const page = ctx.air.page;
  const there = where(b, page, now);
  const spot = there && spotIn(f.frame, there, page);
  if (!spot) return awayBee(b, now, rand);
  const flower = b.flower ? ctx.flowers.get(b.flower) : undefined;
  switch (f.purpose) {
    case 'visit': case 'enter': return flower ? approach(b, spot, flower, page, now, rand) : hoverHere(b, spot, now, between(rand, ...HOVER));
    case 'bonk': {
      const contact = b.bonk && onPage(page, b.bonk.contact);
      if (!b.bonk || !contact || !there) return hoverHere(b, spot, now, between(rand, ...HOVER));
      const held = spotIn(b.bonk.contact.frame, there, page);
      if (!held) return hoverHere(b, spot, now, between(rand, ...HOVER));
      return timed({ ...b, at: held, dir: b.bonk.dir, flight: null }, 'bonk', now, (apart(there, contact) / CRUISE) * 1000, b.bonk.contact);
    }
    case 'leave': return awayBee(b, now, rand);
    default: return hoverHere({ ...b, calm: Math.max(b.calm, now) }, spot, now, AFTER_DODGE);
  }
}

// Which way it faces along a flight: the way it is heading, keeping the way
// it faced while that is nearly straight up or down.
function facingOn(b: Bee, f: Flight, s: number): 1 | -1 {
  const { dx } = along(f.route, Math.min(f.route.length, s + 2));
  return facingFrom(dx, 0.05, b.dir);
}
