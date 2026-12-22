import { keepByKey, shareOut } from '../decor';
import { clearRuns, type Ledge, type Obstacle } from '../floors';
import { distance, type Segment } from '../pointer';
import { hash } from '../seed';
import { CROCUSES, SNOWDROPS, SHOOTS, BUDS, type Picture } from './art';

// Snowdrops and crocuses coming up along the ledges. Each has a place and a
// share of the season of its own, so they come one by one: shoots, then
// buds, then flowers. Seeded per ledge and in ledge-local x. A cursor passing
// close sets them nodding.

// The tallest is 15.7, set a pixel into the ledge.
const CLEAR = 15;
const INSET = 10;
const SLOT = 52;
const MAX_FLOWERS = 44;
const REACH = 18;
const NOD = 1400;
const LEAN = 16;

export type Flower = { key: string; x: number; kind: 'snowdrop' | 'crocus'; picture: Picture; at: number; away: 1 | -1 };
type Bloom = { snowdrops: number; crocuses: number };

// What a flower looks like when the season is this far past its own start.
function stageOf(kind: Flower['kind'], past: number, seed: number): Picture | null {
  if (past <= 0) return null;
  if (past < 0.12) return SHOOTS;
  if (kind === 'crocus') return past < 0.3 ? CROCUSES[2] : CROCUSES[Math.floor(hash(seed) * 2)];
  return past < 0.24 ? BUDS : SNOWDROPS[Math.floor(hash(seed) * SNOWDROPS.length)];
}

function flowersOn(id: number, f: Ledge, obstacles: readonly Obstacle[], bloom: Bloom): Flower[] {
  if (bloom.snowdrops <= 0 && bloom.crocuses <= 0) return [];
  return clearRuns(f, obstacles, CLEAR, { inset: INSET }).flatMap((run) => {
    const slots = Math.max(0, Math.floor((run.hi - run.lo) / SLOT));
    return Array.from({ length: slots }, (_, i) => i).flatMap((i): Flower[] => {
      const seed = id * 61 + Math.round(run.lo) * 3 + i * 13;
      const kind = hash(seed) < 0.42 ? 'crocus' : 'snowdrop';
      const share = kind === 'crocus' ? bloom.crocuses : bloom.snowdrops;
      const picture = stageOf(kind, share * 1.15 - (0.1 + 0.9 * hash(seed + 1)), seed + 2);
      return picture ? [{ key: `${id}:${Math.round(run.lo)}:${i}`, x: run.lo + SLOT * (i + 0.2 + 0.6 * hash(seed + 3)), kind, picture, at: -Infinity, away: 1 }] : [];
    });
  });
}

export function reconcileFlowers(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], bloom: Bloom, old: ReadonlyMap<number, Flower[]> = new Map()): Map<number, Flower[]> {
  const fresh = [...floors].map(([id, f]) => [id, keepByKey(old.get(id), flowersOn(id, f, obstacles, bloom), (before, now) => ({ ...now, at: before.at, away: before.away }))] as const);
  const kept = shareOut(fresh.map(([, flowers]) => flowers), MAX_FLOWERS);
  return new Map(fresh.map(([id, flowers]) => [id, flowers.filter((p) => kept.has(p))]));
}

export function brushFlowers(flowers: ReadonlyMap<number, Flower[]>, floors: ReadonlyMap<number, Ledge>, stroke: Segment): ReadonlyMap<number, Flower[]> {
  const hit = (f: Ledge, p: Flower) => stroke.at - p.at > NOD / 3 && distance({ x: f.left + p.x, y: f.y - 8 }, stroke.from, stroke.to) < REACH;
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
