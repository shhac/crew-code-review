import { shareOut } from '../../decor';
import { clearance, type Ledge, type Obstacle } from '../../floors';
import { clamp, clamp01, mix, rad } from '../../math';
import { distance, type Segment } from '../../pointer';
import { between, hash, pick, type Rand } from '../../seed';
import { LEAVES, ROSE_PETALS, type Picture } from '../art';
import type { Year } from '../calendar';
import { spotsOn } from './spots';

// Fallen leaves and rose petals lying about on the ledges. A cursor going
// through them sends them up and over, turning, to lie somewhere else; a
// breath of wind now and then moves one by itself. Each stays where it lands
// while the page stands.

type Fallen = 'leaves' | 'petals';
type Lying = { x: number; turn: number };
type Hop = { at: number; from: Lying; height: number; lasts: number };
export type Scrap = Lying & {
  key: string; kind: Fallen; picture: Picture; scale: number; flip: 1 | -1;
  // Where it first fell, and the clear stretch it may be blown about.
  home: number; lo: number; hi: number; hop: Hop | null;
};

const PILES: Record<Fallen, { pictures: readonly Picture[]; every: number; share: number; most: number; salt: number }> = {
  leaves: { pictures: LEAVES, every: 22, share: 0.55, most: 80, salt: 500 },
  petals: { pictures: ROSE_PETALS, every: 26, share: 0.6, most: 56, salt: 900 },
};
const LEAST = 11;
const REACH = 15;
const HIGHEST = 15;
const SUNK = 0.8;

function scattered(id: number, f: Ledge, obstacles: readonly Obstacle[], kind: Fallen, amount: number): Scrap[] {
  const { pictures, every, share, salt } = PILES[kind];
  return spotsOn(id, f, obstacles, { every, least: LEAST, inset: 10, half: 6, salt }).flatMap((s): Scrap[] => {
    // Blown together: thick in some places and none in others.
    const pile = 0.5 + 0.5 * Math.sin((s.x + s.seed) / 47);
    if (hash(s.seed) >= amount * share * (0.35 + 1.3 * pile)) return [];
    const picture = pictures[Math.floor(hash(s.seed + 1) * pictures.length)];
    return [{
      key: `${kind}:${s.key}`, kind, picture, x: s.x, home: s.x, lo: s.run.lo + 4, hi: s.run.hi - 4, turn: -50 + 100 * hash(s.seed + 2),
      scale: 0.78 + 0.22 * hash(s.seed + 4), flip: hash(s.seed + 5) < 0.5 ? -1 : 1, hop: null,
    }];
  });
}

export type Litter = ReadonlyMap<number, Scrap[]>;
export function reconcileLitter(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], year: Pick<Year, Fallen>, old: Litter = new Map()): Litter {
  const kinds = (['leaves', 'petals'] as const).filter((kind) => year[kind] > 0);
  if (!kinds.length) return new Map();
  const fresh = [...floors].map(([id, f]) => {
    const before = new Map(old.get(id)?.map((s) => [s.key, s]));
    return [id, kinds.map((kind) => scattered(id, f, obstacles, kind, year[kind]).map((s) => {
      const was = before.get(s.key);
      return was && was.home === s.home && was.x >= s.lo && was.x <= s.hi ? { ...s, x: was.x, turn: was.turn, hop: was.hop } : s;
    }))] as const;
  });
  const kept = new Set(kinds.flatMap((kind, k) => [...shareOut(fresh.map(([, piles]) => piles[k]), PILES[kind].most)]));
  return new Map(fresh.map(([id, piles]) => [id, piles.flat().filter((s) => kept.has(s))]));
}

export const aloft = (s: Scrap, now: number) => !!s.hop && now < s.hop.at + s.hop.lasts;

// Up and over by dx, as high as there is room for all the way.
function hopped(s: Scrap, f: Ledge, obstacles: readonly Obstacle[], dx: number, now: number, rand: Rand): Scrap {
  const x = clamp(s.x + dx, s.lo, s.hi);
  const room = clearance(f, obstacles, Math.min(s.x, x) - 6, Math.max(s.x, x) + 6);
  const height = Math.max(0, Math.min(HIGHEST, room - LEAST)) * between(rand, 0.6, 1);
  const spin = Math.sign(dx) * between(rand, 90, 300);
  return { ...s, x, turn: Math.max(-50, Math.min(50, ((s.turn + spin) % 100))), hop: { at: now, from: { x: s.x, turn: s.turn }, height, lasts: 420 + 14 * Math.abs(dx) } };
}

export function brushLitter(litter: Litter, floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], stroke: Segment, rand: Rand): Litter {
  const moved = new Map([...litter].flatMap(([id, scraps]) => {
    const f = floors.get(id);
    if (!f || !scraps.some((s) => distance({ x: f.left + s.x, y: f.y - 4 }, stroke.from, stroke.to) < REACH)) return [];
    const push = clamp((stroke.to.x - stroke.from.x) * 2.2, -46, 46);
    return [[id, scraps.map((s) => {
      if (aloft(s, stroke.at) || distance({ x: f.left + s.x, y: f.y - 4 }, stroke.from, stroke.to) >= REACH) return s;
      const way = Math.abs(push) > 3 ? push : between(rand, -9, 9);
      return hopped(s, f, obstacles, way * between(rand, 0.5, 1.2), stroke.at, rand);
    })] as const];
  }));
  return moved.size ? new Map([...litter, ...moved]) : litter;
}

// A breath of wind along one ledge that is in sight.
export function breathe(litter: Litter, floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], seen: (f: Ledge) => boolean, now: number, rand: Rand): Litter {
  const about = [...litter].flatMap(([id, scraps]) => { const f = floors.get(id); return f && scraps.length && seen(f) ? [{ id, f, scraps }] : []; });
  if (!about.length) return litter;
  const { id, f, scraps } = pick(rand, about);
  const middle = pick(rand, scraps).x;
  const way = rand() < 0.7 ? 1 : -1;
  return new Map([...litter, [id, scraps.map((s) => (Math.abs(s.x - middle) < 60 && !aloft(s, now) ? hopped(s, f, obstacles, way * between(rand, 14, 40), now + between(rand, 0, 180), rand) : s))]]);
}

// How a scrap lies now: its middle, over the ledge, and its turn.
export function scrapAt(s: Scrap, now: number): { x: number; y: number; turn: number } {
  const t = s.hop ? clamp01((now - s.hop.at) / s.hop.lasts) : 1;
  const turn = s.hop ? mix(s.hop.from.turn, s.turn + 360 * Math.sign(s.x - s.hop.from.x) * (s.hop.height > 4 ? 1 : 0), t) : s.turn;
  const { width, height } = s.picture;
  // Lying on whichever part of it is lowest, and settled into the ledge, but
  // not onto whatever has that for its top edge.
  const half = (Math.abs(Math.sin(rad(turn))) * width + Math.abs(Math.cos(rad(turn))) * height) * 0.5 * s.scale;
  const under = Math.max(half * 0.8, half - SUNK);
  return { x: s.hop ? mix(s.hop.from.x, s.x, t) : s.x, y: -under - (s.hop ? 4 * s.hop.height * t * (1 - t) : 0), turn };
}
