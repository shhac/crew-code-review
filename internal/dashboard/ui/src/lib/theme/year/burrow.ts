import { apart, clamp01, smooth } from '../math';
import type { Cursor, Point } from '../pointer';
import { between, type Rand } from '../seed';
import { FACES } from './art';

// Whoever is at home in a burrow. It looks out now and then, watches a cursor
// that is about, and is gone the moment one comes at it, to try again once
// the coast is clear.

const RISE = 380;
const DUCK = 150;
const SCARED = 36;
const CLEAR = 70;
const WATCHES = 420;
const FLINCH = 1600;
const BLINK = 130;

// up is when it last started up, down when it last started down; next is
// when it means to do the other.
export type Peeker = { out: boolean; since: number; next: number; blink: number; cocked: number };

export const createPeeker = (now: number, rand: Rand): Peeker => ({ out: false, since: -Infinity, next: now + between(rand, 900, 2600), blink: now, cocked: -Infinity });

const apartFrom = (home: Point, cursor: Point | null) => (cursor ? apart(cursor, home) : Infinity);

export function stepPeeker(p: Peeker, home: Point, now: number, rand: Rand, cursor: Cursor | null): Peeker {
  const near = apartFrom(home, cursor);
  if (p.out && near < SCARED) return { ...p, out: false, since: now, next: now + FLINCH + between(rand, 0, 900) };
  // It does not come up under a cursor's nose.
  if (!p.out && near < CLEAR) return { ...p, next: Math.max(p.next, now + 500) };
  const blinked = now >= p.blink ? { ...p, blink: now + between(rand, 1800, 4600) } : p;
  if (now < p.next) return blinked;
  return p.out ? { ...blinked, out: false, since: now, next: now + between(rand, 2500, 7000) } : { ...blinked, out: true, since: now, next: now + between(rand, 5000, 10000) };
}

// Something worth a look: up it comes, an ear cocked.
export const startle = (p: Peeker, now: number, rand: Rand): Peeker =>
  ({ ...p, out: true, since: p.out ? p.since : now, next: now + between(rand, 4000, 6000), cocked: now });

// How far up it is, 0 hidden to 1 out.
export function height(p: Peeker, now: number): number {
  const t = clamp01((now - p.since) / (p.out ? RISE : DUCK));
  return p.out ? smooth(t) : 1 - t;
}

// Which of its faces shows. mirrored: the drift is drawn turned about, so
// its right is the page's left.
export function faceOf(p: Peeker, home: Point, now: number, cursor: Cursor | null, mirrored: boolean): number {
  if (p.blink - now < BLINK) return FACES.blink;
  if (now - p.cocked < 1500) return FACES.cocked;
  if (!cursor || apartFrom(home, cursor) > WATCHES || Math.abs(cursor.x - home.x) < 26) return FACES.ahead;
  return cursor.x > home.x !== mirrored ? FACES.right : FACES.left;
}
