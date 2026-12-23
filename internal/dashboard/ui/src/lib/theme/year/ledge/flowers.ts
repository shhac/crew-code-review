import { keepByKey, shareOut } from '../../decor';
import type { Ledge, Obstacle } from '../../floors';
import { clamp01, mix } from '../../math';
import { distance, type Segment } from '../../pointer';
import { hash } from '../../seed';
import { BLOOMS, BUDS, SHOOTS, type Picture } from '../art';
import type { Year } from '../calendar';
import { spotsOn, type Spot } from './spots';

// What comes up along the ledges from the first snowdrop to the last
// toadstool. Each spot has a share of each season of its own, so they come
// one by one: shoots, then buds, then flowers, and one kind gives way to the
// next. A cursor passing close sets them nodding, and opens what is in bud.

export type Bloom = keyof typeof BLOOMS;
export type Blooms = Pick<Year, `${Bloom}`>;

const EVERY = 34;
const LEAST = 13;
const HALF = 11;
const MAX_FLOWERS = 64;
const REACH = 18;
const NOD = 1400;
const LEAN = 16;
// How long one opened by a cursor stays open.
const AWAKE = 9000;
const OPENS = 260;

// The share of the spots each kind fills at its height, and what it shows
// before it flowers.
const KINDS: Record<Bloom, { share: number; shoots?: Picture; bud?: Picture }> = {
  snowdrops: { share: 0.62, shoots: SHOOTS, bud: BUDS },
  crocuses: { share: 0.62, shoots: SHOOTS, bud: BLOOMS.crocuses[2] },
  daffodils: { share: 0.5, shoots: SHOOTS },
  primroses: { share: 0.45 },
  daisies: { share: 0.5 },
  blackberries: { share: 0.4 },
  toadstools: { share: 0.34 },
};
const isBloom = (name: string): name is Bloom => name in KINDS;
const ALL = Object.keys(KINDS).filter(isBloom);

export type Flower = {
  key: string; x: number; kind: Bloom; picture: Picture; scale: number; flip: 1 | -1;
  // What it opens into, while in bud.
  opens: Picture | null;
  // When it was last brushed, and which way.
  at: number; away: 1 | -1;
};

// How far past its own start a kind is on a spot; the furthest along has it.
function growing(spot: Spot, blooms: Blooms): { kind: Bloom; past: number } | null {
  const up = ALL.map((kind, i) => ({ kind, past: blooms[kind] * 1.1 - (0.08 + hash(spot.seed + 20 + i * 7) / KINDS[kind].share) })).filter((k) => blooms[k.kind] > 0 && k.past > 0);
  return up.length ? up.reduce((most, k) => (k.past > most.past ? k : most)) : null;
}

function flowerAt(spot: Spot, blooms: Blooms): Flower[] {
  const up = growing(spot, blooms);
  if (!up) return [];
  const { kind, past } = up;
  const { shoots, bud } = KINDS[kind];
  const pictures = BLOOMS[kind];
  const flowering = pictures[Math.floor(hash(spot.seed + 2) * pictures.length)];
  const picture = past < 0.08 && shoots ? shoots : past < 0.24 && bud ? bud : flowering;
  const grown = bud || picture === shoots ? 1 : mix(0.55, 1, clamp01(past / 0.24));
  const scale = Math.min(1, (spot.room - 1) / picture.height) * grown * (0.88 + 0.24 * hash(spot.seed + 4));
  return [{
    key: spot.key, x: spot.x, kind, picture, scale: Math.min(scale, (spot.room - 1) / picture.height), flip: hash(spot.seed + 5) < 0.5 ? -1 : 1,
    opens: picture === bud ? flowering : null, at: -Infinity, away: 1,
  }];
}

export function reconcileFlowers(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], blooms: Blooms, old: ReadonlyMap<number, Flower[]> = new Map()): Map<number, Flower[]> {
  if (!ALL.some((kind) => blooms[kind] > 0)) return new Map();
  const fresh = [...floors].map(([id, f]) => {
    const flowers = spotsOn(id, f, obstacles, { every: EVERY, least: LEAST, inset: 12, half: HALF, salt: 0 }).flatMap((spot) => flowerAt(spot, blooms));
    return [id, keepByKey(old.get(id), flowers, (before, now) => ({ ...now, at: before.at, away: before.away }))] as const;
  });
  const kept = shareOut(fresh.map(([, flowers]) => flowers), MAX_FLOWERS);
  return new Map(fresh.map(([id, flowers]) => [id, flowers.filter((p) => kept.has(p))]));
}

export function brushFlowers(flowers: ReadonlyMap<number, Flower[]>, floors: ReadonlyMap<number, Ledge>, stroke: Segment): ReadonlyMap<number, Flower[]> {
  const hit = (f: Ledge, p: Flower) => stroke.at - p.at > NOD / 3 && distance({ x: f.left + p.x, y: f.y - 9 }, stroke.from, stroke.to) < REACH;
  if (![...flowers].some(([id, ps]) => { const f = floors.get(id); return f && ps.some((p) => hit(f, p)); })) return flowers;
  return new Map([...flowers].map(([id, ps]) => {
    const f = floors.get(id);
    return [id, f ? ps.map((p) => (hit(f, p) ? { ...p, at: stroke.at, away: stroke.to.x >= stroke.from.x ? 1 : -1 } : p)) : ps];
  }));
}

// Pushed over and nodding back upright, in degrees.
export function nodOf(p: Flower, now: number): number {
  const t = (now - p.at) / NOD;
  return t >= 0 && t < 1 ? LEAN * p.away * (1 - t) ** 2 * Math.cos(t * 14) : 0;
}
export const nodding = (p: Flower, now: number) => now - p.at < NOD;

// What it shows now, and how big: a bud brushed open swells into its flower,
// and closes again after a while.
export function shownAs(p: Flower, now: number): { picture: Picture; scale: number } {
  const since = now - p.at;
  if (!p.opens || since < 0 || since > AWAKE) return p;
  const swelling = 0.8 + 0.2 * Math.min(clamp01(since / OPENS), clamp01((AWAKE - since) / OPENS));
  // Flowers of a kind are all drawn to one height, near enough, so its spot
  // has room for it either way.
  return { picture: p.opens, scale: Math.min(p.scale, (p.scale * p.picture.height) / p.opens.height) * swelling };
}
