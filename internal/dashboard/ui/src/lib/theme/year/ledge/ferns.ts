import { keepByKey, shareOut } from '../../decor';
import type { Ledge, Obstacle } from '../../floors';
import { clamp01, mix, smooth } from '../../math';
import { distance, type Segment } from '../../pointer';
import { hash } from '../../seed';
import { FERNS, type Picture } from '../art';
import { spotsOn } from './spots';

// Feathers of frost grown up from the ledges on the coldest days. A cursor's
// warmth melts the ones it goes by, and they grow back.

const EVERY = 58;
const LEAST = 13;
const MAX_FERNS = 34;
const REACH = 26;
const MELTS = 420;
const GONE = 2600;
const BACK = 5200;
const STUB = 0.12;

export type Fern = { key: string; x: number; picture: Picture; scale: number; flip: 1 | -1; at: number };
export type Ferns = ReadonlyMap<number, Fern[]>;

export function reconcileFerns(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], frost: number, old: Ferns = new Map()): Ferns {
  if (frost <= 0) return new Map();
  const fresh = [...floors].map(([id, f]) => [id, keepByKey(old.get(id), spotsOn(id, f, obstacles, { every: EVERY, least: LEAST, inset: 14, half: 13, salt: 300 }).flatMap((s): Fern[] => {
    const grown = clamp01((frost - 0.2 - 0.6 * hash(s.seed)) / 0.2);
    if (!grown || hash(s.seed + 1) > 0.7) return [];
    const picture = FERNS[Math.floor(hash(s.seed + 2) * FERNS.length)];
    const scale = Math.min(0.72 + 0.28 * hash(s.seed + 4), (s.room - 1) / picture.height) * mix(0.4, 1, grown);
    return [{ key: s.key, x: s.x, picture, scale, flip: hash(s.seed + 5) < 0.5 ? -1 : 1, at: -Infinity }];
  }), (before, now) => ({ ...now, at: before.at }))] as const);
  const kept = shareOut(fresh.map(([, ferns]) => ferns), MAX_FERNS);
  return new Map(fresh.map(([id, ferns]) => [id, ferns.filter((p) => kept.has(p))]));
}

export function warmFerns(ferns: Ferns, floors: ReadonlyMap<number, Ledge>, stroke: Segment): Ferns {
  const near = (f: Ledge, p: Fern) => distance({ x: f.left + p.x, y: f.y - 9 }, stroke.from, stroke.to) < REACH;
  const warmed = new Map([...ferns].flatMap(([id, ps]) => {
    const f = floors.get(id);
    if (!f || !ps.some((p) => near(f, p))) return [];
    // Kept melted while it stays by them, rather than melting over again.
    return [[id, ps.map((p) => (near(f, p) ? { ...p, at: stroke.at - Math.min(MELTS, Math.max(0, (1 - standing(p, stroke.at)) / (1 - STUB)) * MELTS) } : p))] as const];
  }));
  return warmed.size ? new Map([...ferns, ...warmed]) : ferns;
}

// How much of it stands: all of it, melting down to a stub, and back.
export function standing(p: Fern, now: number): number {
  const since = now - p.at;
  if (since < 0 || since >= GONE + BACK) return 1;
  if (since < MELTS) return mix(1, STUB, since / MELTS);
  return mix(STUB, 1, smooth((since - GONE) / BACK));
}
export const melting = (p: Fern, now: number) => now - p.at < MELTS;
