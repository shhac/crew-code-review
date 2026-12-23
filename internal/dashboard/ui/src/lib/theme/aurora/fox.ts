import type { Ledge, PageMap, Run } from '../floors';
import {
  arriving, bodyOf, clampTo, clearOf, entries, exitEnd, ledgeEnds, lengthOf, noticing, pageAt, pointClaim, roomiest, runAt, runUnder, spare, staysPut,
  stretchAmong, towardTarget, within,
  type Claim, type Entry, type Trip, type Walker,
} from '../ledges';
import { apart, clamp01, sign } from '../math';
import type { Cursor, Point } from '../pointer';
import { between, maxBy, pick, type Rand } from '../seed';

// Arctic foxes asleep, each curled up on its own ledge or well apart on a
// shared one. A cursor passing makes an ear twitch; one that lingers close
// wakes that fox, and it stretches and trots off to sleep somewhere else,
// changing ledge only at a ledge's end, out of sight, while any others near
// it look up. Now and then, on its own, one wakes and pounces on something
// under the snow. Only one fox is ever up and about at a time, so they never
// cross. Everything is in ledge-local x, so a fox rides along with its card
// as the page scrolls. design-docs/aurora/README.md has the full state table.

// The space each pose takes on the page, anchored at its bottom centre on
// the ledge: the box fox-rig.ts's drawing stays inside at every moment of
// its stride, leap or sway (its tests check this).
export const POSES = {
  curled: { width: 23.5, height: 19.5 },
  alert: { width: 23.5, height: 22.25 },
  trot: { width: 45.5, height: 26 },
  bow: { width: 47.5, height: 27.75 },
  sit: { width: 47.75, height: 26.75 },
  pounce: { width: 48, height: 28.5 },
} as const;
type Pose = keyof typeof POSES;

// Wherever the fox lies or trots needs this much clear space above the
// ledge, counting REACH: it may stand that far up past the bottom edge of a
// card or rule above, into their empty edges, never over content. The
// dashboard's gaps between cards are about 25px, and the first row of cards
// has 22px up to the heading rule.
const CLEAR = 27;
const REACH = 6;
// Somewhere to sleep is at least this long; somewhere to trot in to, longer.
const MIN_SPOT = 40;
const MIN_ENTRY = 90;
const MIN_MOVE = 60;

const EAR_REACH = 110;
const EAR = 450;
const EAR_REST = 1200;
// A cursor event this recent counts as the cursor passing.
const MOVING = 120;
const NEAR = 64;
const LINGER = 1500;
const WAKE = 500;
export const STRETCH = 1100;
export const SPEED = 40;
export const FADE = 14;
// Settling, it turns about twice.
const TURN = 300;
const SETTLE = 3 * TURN;
export const CROUCH = 650;
export const LEAP = 600;
const LEAP_LENGTH = 36;
const MAX_HOP = 12;
const MIN_HOP = 4;
const DIG = 900;
export const SHAKE = 700;
// How long sitting down takes, and getting up again; and how long one sits
// looking about before it curls up, once it has got where it was going.
export const SIT_DOWN = 420;
const SITS = { min: 5000, max: 9000 };
// A cursor lingering by one already awake moves it on sooner.
const LINGER_AWAKE = 700;
// Foxes on one ledge lie at least this far apart, centre to centre.
const SPACING = 120;

export type Mode = 'asleep' | 'waking' | 'stretch' | 'trot' | 'exit' | 'away' | 'enter' | 'settle' | 'crouch' | 'leap' | 'dig' | 'shake' | 'sit';
// Where a fox changing ledge is going: the end of the ledge it trots in from,
// and where it will lie down.
export type { Trip };
export type Fox = {
  id: number;
  // Its own blinks and breaths, so no two foxes keep time.
  seed: number;
  // Distance trotted, which drives its steps.
  walked: number;
  // Looking up, roused by another fox or a cursor it may not run from yet,
  // until then.
  look: number;
  floor: number;
  x: number;
  dir: 1 | -1;
  mode: Mode;
  // When it took up what it is doing now.
  since: number;
  // When the current timed mode ends; asleep, when it wakes on its own.
  until: number;
  // Where a trot or a leap ends, and where a leap or an entry began.
  target: number;
  from: number;
  hop: number;
  trip: Trip | null;
  // The ear is up until ear, and cannot twitch again before earRest.
  ear: number;
  earRest: number;
  // Since when a cursor has been close, or null.
  near: number | null;
  // Whether this waking was the cursor's doing.
  startled: boolean;
  // Sat down to curl up where it is, not to be off again.
  drowsy: boolean;
};
// Where it lies or trots, its whole body stays on the clear run, not just
// its middle, and it keeps SPACING from the other foxes.
const FOX: Walker = { clear: CLEAR, reach: REACH, half: POSES.trot.width / 2, spacing: SPACING };
const body = (r: Run): Run => bodyOf(r, FOX.half);
const flip = (d: 1 | -1): 1 | -1 => (d === 1 ? -1 : 1);

// Who a fox is, kept across every change of place.
type Self = Pick<Fox, 'id' | 'seed' | 'walked'>;
export const fresh = (id: number): Self => ({ id, seed: id + 1, walked: 0 });

function asleepAt(self: Self, floor: number, x: number, now: number, restless: number, dir: 1 | -1 = 1): Fox {
  return { ...self, look: 0, floor, x, dir, mode: 'asleep', since: now, until: now + restless, target: x, from: x, hop: 0, trip: null, ear: 0, earRest: 0, near: null, startled: false, drowsy: false };
}

// Where the other foxes are, or are going: on the ledge they are on, where a
// trot or a leap will take them, and where a trip will bring them in.
const claims = (others: readonly Fox[]): Claim[] => others.flatMap((o) => [
  ...(o.mode === 'away' ? [] : [pointClaim(o.floor, o.x), pointClaim(o.floor, o.target)]),
  ...(o.trip ? [pointClaim(o.trip.floor, o.trip.entry), pointClaim(o.trip.floor, o.trip.x)] : []),
]);
const clear = (taken: readonly Claim[], floor: number, a: number, b: number) => clearOf(taken, floor, a, b, SPACING);

// Where a fox could lie: the longest clear run in view, away from the other
// foxes, on a ledge with no fox on it where there is one.
const roomiestSpot = (scene: PageMap, others: readonly Fox[]) => roomiest(scene, claims(others), FOX, MIN_SPOT);

export function createFox(scene: PageMap, now: number, rand: Rand, others: readonly Fox[] = [], self: Self = fresh(0)): Fox | null {
  const spot = roomiestSpot(scene, others);
  if (!spot) return null;
  const x = between(rand, spot.room.lo, spot.room.hi);
  return asleepAt(self, spot.floor, x, now, between(rand, 20000, 40000), rand() < 0.5 ? -1 : 1);
}

// Reduced motion: asleep, and kept where it lay while that spot stays clear,
// so a scroll never moves it; otherwise in the middle of a free stretch.
// Placed afresh, it keeps clear of `avoid` (by default the same others).
export function restingFox(scene: PageMap, previous: Fox | null, others: readonly Fox[] = [], self: Self = previous ?? fresh(0), avoid: readonly Fox[] = others): Fox | null {
  if (previous && liesStill(previous, scene, others)) return asleepAt(self, previous.floor, previous.x, 0, Infinity, previous.dir);
  const spot = roomiestSpot(scene, avoid);
  return spot ? asleepAt(self, spot.floor, (spot.room.lo + spot.room.hi) / 2, 0, Infinity) : null;
}

// Whether a fox can lie where it is: all of it on a clear run, and no other
// fox too close.
const liesStill = (fox: Fox, scene: PageMap, others: readonly Fox[]) => fox.mode !== 'away' && staysPut(fox, scene, FOX, claims(others));

// After a layout change. A fox out of sight keeps its trip (checked when it
// arrives). Otherwise it stays on its ledge, whatever it is doing, while the
// stretch under it is still clear and no other fox is too close to it or to
// the way it is going, pulled back inside it if that shrank; if not, it is
// placed asleep somewhere new, clear of `avoid`, without animation. Leaving, it only ever goes at a ledge's end: if that
// end is now covered, it trots to where the run stops instead and settles.
export function reconcileFox(fox: Fox, scene: PageMap, now: number, rand: Rand, others: readonly Fox[] = [], avoid: readonly Fox[] = others): Fox | null {
  if (fox.mode === 'away') return fox;
  const f = scene.floors.get(fox.floor);
  const run = f && runUnder(f, scene, FOX, fox.x);
  const crowded = !clear(claims(others), fox.floor, fox.x, fox.target);
  if (!f || !run || lengthOf(run) < 2 * FOX.half || crowded) return createFox(scene, now, rand, avoid, fox);
  // Coming or going, it is at the run's end; otherwise all of it is on the run.
  const room = fox.mode === 'exit' || fox.mode === 'enter' ? run : body(run);
  const kept = { ...fox, x: clampTo(room, fox.x), target: clampTo(room, fox.target), from: clampTo(room, fox.from) };
  if (kept.mode !== 'exit' || ledgeEnds(f, run).includes(kept.target)) return kept;
  return { ...kept, mode: 'trot', target: clampTo(body(run), kept.target), trip: null };
}

// Where the fox is drawn, or null while it is out of sight.
type FoxView = Point & { pose: Pose; dir: 1 | -1; opacity: number };

// How far through its leap the fox is, 0 to 1.
export const leapt = (fox: Pick<Fox, 'until'>, now: number) => clamp01(1 - (fox.until - now) / LEAP);

// Leaving, it fades over the last FADE px before its ledge's end; entering,
// over the first FADE px from the other's.
function fade(fox: Fox): number {
  if (fox.mode === 'exit') return Math.min(1, Math.abs(fox.target - fox.x) / FADE);
  if (fox.mode === 'enter') return Math.min(1, Math.abs(fox.x - fox.from) / FADE);
  return 1;
}

export function foxView(fox: Fox, scene: PageMap, now: number): FoxView | null {
  const f = scene.floors.get(fox.floor);
  if (!f || fox.mode === 'away') return null;
  const t = leapt(fox, now);
  const lift = fox.mode === 'leap' ? 4 * fox.hop * t * (1 - t) : 0;
  // Settling, it turns about on the spot: a flip every TURN ms.
  const turns = fox.mode === 'settle' ? Math.floor(Math.max(0, now - (fox.until - SETTLE)) / TURN) : 0;
  return { ...pageAt(f, fox.x, lift), pose: poseOf(fox, now), dir: turns % 2 ? flip(fox.dir) : fox.dir, opacity: fade(fox) };
}

export function poseOf(fox: Pick<Fox, 'mode' | 'ear' | 'look'>, now: number): Pose {
  switch (fox.mode) {
    case 'asleep': return fox.ear > now || fox.look > now ? 'alert' : 'curled';
    case 'waking': return 'alert';
    case 'stretch': case 'crouch': return 'bow';
    case 'leap': case 'dig': case 'shake': return 'pounce';
    case 'sit': return 'sit';
    default: return 'trot';
  }
}

const centre = (fox: Fox, f: Ledge): Point => pageAt(f, fox.x, POSES.curled.height / 2);

// How much clear space is left above a pose over the stretch from x0 to x1
// (its centre's travel); negative when it does not fit.
const spareFor = (f: Ledge, scene: PageMap, pose: Pose, x0: number, x1 = x0) => spare(f, scene, FOX, POSES[pose], x0, x1);

// A pounce needs the run ahead and room above for the arc; it prefers the
// way the fox already faces. Returns the leap, or null.
function pounce(fox: Fox, f: Ledge, scene: PageMap, taken: readonly Claim[]): { target: number; hop: number } | null {
  const run = runAt(f, scene, FOX, fox.x);
  if (!run) return null;
  const leaps = [fox.dir, -fox.dir].map((d) => fox.x + d * LEAP_LENGTH).filter((to) => within(body(run), to) && clear(taken, fox.floor, fox.x, to));
  // A pixel short of the space above, so the arc never touches what is there.
  const leap = leaps.map((target) => ({ target, hop: spareFor(f, scene, 'pounce', fox.x, target) - 1 })).find((l) => l.hop >= MIN_HOP);
  return leap ? { ...leap, hop: Math.min(MAX_HOP, leap.hop) } : null;
}

// Somewhere to go: another ledge in view it can trot in to, else further
// along its own run, away from the cursor when the cursor woke it; or
// nowhere, and it settles back down where it is. Never past another fox,
// nor to within SPACING of one.
function depart(fox: Fox, scene: PageMap, now: number, rand: Rand, cursor: Cursor | null, taken: readonly Claim[]): Fox {
  const f = scene.floors.get(fox.floor);
  const run = f && runAt(f, scene, FOX, fox.x);
  if (!f || !run) return settle(fox, now);
  const avoid = fox.startled ? cursor : null;
  // Farthest from the cursor that woke it, or any at random.
  const choose = <T>(items: readonly T[], away: (item: T, from: Point) => number) => {
    if (avoid) return maxBy(items, (item) => away(item, avoid));
    return items.length ? pick(rand, items) : undefined;
  };
  // Out by the end away from the cursor, or else the nearer one.
  const exit = exitEnd(f, run, fox, taken, SPACING, avoid);
  const way = exit === undefined ? undefined : choose(waysOn(fox, scene, rand, taken), (e, from) => apart(e.at, from));
  if (exit !== undefined && way) return { ...fox, mode: 'exit', target: exit, dir: sign(exit - fox.x), trip: way.trip };
  // Along its own run, stopping SPACING short of the nearest fox each way.
  const lane = stretchAmong(body(run), taken, fox.floor, fox.x, SPACING, { edge: 'past' });
  const reachTo = (d: -1 | 1) => (d < 0 ? fox.x - lane.lo : lane.hi - fox.x);
  const sides = ([-1, 1] as const).filter((d) => reachTo(d) >= MIN_MOVE);
  const side = choose(sides, (d, from) => Math.abs(f.left + fox.x + d * MIN_MOVE - from.x));
  if (!side) return settle(fox, now);
  return { ...fox, mode: 'trot', target: fox.x + side * between(rand, MIN_MOVE, reachTo(side)), dir: side };
}

// Every way onto another ledge in view: in at one of its ends (at, on the
// page), to lie down 30px or more inside.
const waysOn = (fox: Fox, scene: PageMap, rand: Rand, taken: readonly Claim[]): Entry[] =>
  entries(scene, FOX, fox.floor, MIN_ENTRY, taken, (r, entry, inward) => entry + inward * between(rand, 30, lengthOf(r) - 16));

const settle = (fox: Fox, now: number): Fox => ({ ...fox, mode: 'settle', until: now + SETTLE, trip: null });

// Sat up looking about before it curls up; or, already up when it is first
// seen, until it is off somewhere.
const sit = (fox: Fox, now: number, rand: Rand): Fox => ({ ...fox, mode: 'sit', until: now + between(rand, SITS.min, SITS.max), trip: null, near: null, startled: false, drowsy: true });
export const satUp = (fox: Fox, now: number, until: number): Fox => ({ ...fox, mode: 'sit', since: now - SIT_DOWN, until, drowsy: false });

function wake(fox: Fox, now: number, startled: boolean): Fox {
  return { ...fox, mode: 'waking', until: now + WAKE, startled, near: null, ear: 0 };
}

const walk = (fox: Fox, dt: number): Fox => towardTarget(fox, SPEED * dt / 1000);

// Asleep, it still hears the cursor: how long it has been close, and whether
// it is passing near enough to twitch an ear.
function notice(fox: Fox, f: Ledge, now: number, cursor: Cursor | null): Fox {
  const heard = noticing(cursor, centre(fox, f), now, fox.near, { near: NEAR, reach: EAR_REACH, moving: MOVING });
  const near = heard.near;
  return heard.passing && now >= fox.earRest ? { ...fox, near, ear: now + EAR, earRest: now + EAR + EAR_REST } : { ...fox, near };
}

// Up from waking: woken by the cursor, a stretch if there is room to bow;
// woken on its own, a crouch for a pounce if there is one to make. Null
// when neither, and it simply departs.
function rise(fox: Fox, f: Ledge, scene: PageMap, now: number, taken: readonly Claim[]): Fox | null {
  if (fox.startled) return spareFor(f, scene, 'bow', fox.x) >= 0 ? { ...fox, mode: 'stretch', until: now + STRETCH } : null;
  const leap = pounce(fox, f, scene, taken);
  return leap && { ...fox, mode: 'crouch', until: now + CROUCH, target: leap.target, hop: leap.hop, dir: sign(leap.target - fox.x) };
}

// Whether a fox is up and about: anything but asleep, sat or lying down where
// it is; one getting up to be off already is.
const up = (now: number) => (fox: Fox) => {
  if (fox.mode === 'sit') return (fox.startled || !fox.drowsy) && fox.until - now <= SIT_DOWN;
  return fox.mode !== 'asleep' && fox.mode !== 'settle';
};

// One step of a fox's night, given the other foxes. dt is in milliseconds.
// While another is up, it sleeps on: a cursor lingering by it only makes it
// look up, and waking on its own waits a while.
export function stepFox(fox: Fox, scene: PageMap, now: number, dt: number, rand: Rand, cursor: Cursor | null, others: readonly Fox[] = []): Fox {
  const next = stepped(fox, scene, now, dt, rand, cursor, others);
  return next.mode === fox.mode ? next : { ...next, since: now };
}

function stepped(fox: Fox, scene: PageMap, now: number, dt: number, rand: Rand, cursor: Cursor | null, others: readonly Fox[]): Fox {
  const taken = claims(others);
  if (fox.mode === 'away') return now < fox.until ? fox : arrive(fox, scene, now, rand, others);
  const f = scene.floors.get(fox.floor);
  if (!f) return fox;
  switch (fox.mode) {
    case 'asleep': {
      const next = notice(fox, f, now, cursor);
      const busy = others.some(up(now));
      const lingered = next.near !== null && now - next.near >= LINGER;
      if (lingered) return busy ? { ...next, look: now + 300 } : wake(next, now, true);
      if (now < fox.until) return next;
      return busy ? { ...next, until: now + between(rand, 4000, 9000) } : wake(next, now, false);
    }
    case 'waking':
      if (now < fox.until) return fox;
      return rise(fox, f, scene, now, taken) ?? depart(fox, scene, now, rand, cursor, taken);
    case 'stretch':
      return now < fox.until ? fox : depart(fox, scene, now, rand, cursor, taken);
    case 'crouch':
      return now < fox.until ? fox : { ...fox, mode: 'leap', from: fox.x, until: now + LEAP };
    case 'leap': {
      if (now >= fox.until) return { ...fox, x: fox.target, mode: 'dig', until: now + DIG };
      return { ...fox, x: fox.from + (fox.target - fox.from) * leapt(fox, now) };
    }
    case 'dig':
      return now < fox.until ? fox : { ...fox, mode: 'shake', until: now + SHAKE };
    case 'shake':
      return now < fox.until ? fox : sit(fox, now, rand);
    case 'sit': {
      const next = notice(fox, f, now, cursor);
      const lingered = next.near !== null && now - next.near >= LINGER_AWAKE;
      // Still sat until it starts to get up, it waits its turn to be off.
      if (now < fox.until - SIT_DOWN) return lingered && !others.some(up(now)) ? { ...next, until: now + SIT_DOWN, startled: true } : next;
      if (now < fox.until) return fox.drowsy || fox.startled || !others.some(up(now)) ? next : { ...next, until: now + between(rand, 2000, 4000) };
      if (fox.startled) return depart(fox, scene, now, rand, cursor, taken);
      if (fox.drowsy) return settle(fox, now);
      return rise(fox, f, scene, now, taken) ?? depart(fox, scene, now, rand, cursor, taken);
    }
    case 'trot':
    case 'enter': {
      const moved = walk(fox, dt);
      return moved.x === fox.target ? sit(moved, now, rand) : moved;
    }
    case 'exit': {
      const moved = walk(fox, dt);
      return moved.x === fox.target ? { ...moved, mode: 'away', until: now + between(rand, 1200, 2500) } : moved;
    }
    case 'settle':
      // Two turns about, so it lies down facing the way it came in.
      return now < fox.until ? fox : asleepAt(fox, fox.floor, fox.x, now, between(rand, 40000, 90000), fox.dir);
  }
}

// Out of sight, then in at the far ledge's end if that is still somewhere to
// go; if not, it turns up asleep somewhere else.
function arrive(fox: Fox, scene: PageMap, now: number, rand: Rand, others: readonly Fox[]): Fox {
  const trip = arriving(fox.trip, scene, FOX, claims(others), 'run');
  if (trip) {
    return { ...fox, floor: trip.floor, x: trip.entry, from: trip.entry, target: trip.x, dir: sign(trip.x - trip.entry), mode: 'enter', trip: null };
  }
  return createFox(scene, now, rand, others, fox) ?? { ...fox, mode: 'away', until: now + 2000 };
}

