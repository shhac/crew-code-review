import { clamp01 } from '../math';
import type { Point } from '../pointer';
import { between, type Rand } from '../seed';

// Little bursts of snow, ice or moss: kicked up where a cursor brushes a
// ledge, thrown out where an icicle breaks. Each fleck is worked out from when it
// started, stays above the ledge it came from, and is gone in half a second.

export type Fleck = { key: number; x: number; y: number; vx: number; vy: number; r: number; at: number; life: number; colour: string };
const SNOW = '#fff';
export const ICE = '#cfeaf6';
export const MAX_FLECKS = 40;
const PULL = 220;

// How high flecks may go above where they start is the room there.
export function burst(from: Point, room: number, count: number, now: number, rand: Rand, { colour = SNOW, push = 0 }: { colour?: string; push?: number } = {}): Omit<Fleck, 'key'>[] {
  const highest = Math.sqrt(2 * PULL * Math.max(0, Math.min(room - 4, 16)));
  return Array.from({ length: count }, () => ({
    x: from.x + between(rand, -4, 4), y: from.y - 1.5, colour, at: now,
    vx: push + between(rand, -46, 46), vy: -highest * between(rand, 0.45, 1),
    r: between(rand, 0.7, colour === ICE ? 1.4 : 2), life: between(rand, 320, 560),
  }));
}

const counter = { next: 0 };
export function addFlecks(flecks: readonly Fleck[], more: readonly Omit<Fleck, 'key'>[], now: number): Fleck[] {
  const alive = flecks.filter((f) => now < f.at + f.life);
  return [...alive, ...more.map((f) => ({ ...f, key: counter.next++ }))].slice(-MAX_FLECKS);
}

// Where a fleck is now: thrown up and settling back, never below where it
// started.
export function fleckAt(f: Fleck, now: number): (Point & { opacity: number }) | null {
  const t = (now - f.at) / 1000, spent = clamp01((now - f.at) / f.life);
  if (t < 0 || spent >= 1) return null;
  return { x: f.x + f.vx * t, y: Math.min(f.y, f.y + f.vy * t + (PULL * t * t) / 2), opacity: 0.95 * (1 - spent * spent) };
}

export const allSpent = (flecks: readonly Fleck[], now: number) => flecks.every((f) => now > f.at + f.life);
