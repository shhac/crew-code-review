import type { Ledge, PageMap } from '../../floors';
import { clamp01 } from '../../math';
import { distance, type Segment } from '../../pointer';
import { hash } from '../../seed';

// Icicles under the cards, only where there is clear page beneath: never in
// the gap between two cards, never over anything. A cursor flicked through
// one snaps it off; it drops, shatters on whatever is below, and grows back.
// In a thaw they drip. Seeded per ledge and in ledge-local x, from the
// card's bottom edge down; everything that moves is worked out from time.

const CLUSTER_EVERY = 66;
const INSET = 16;
const LONGEST = 34;
// Clear page wanted below an icicle's tip, and the least below the card for
// any to form at all.
const BELOW = 14;
const LEAST = 46;
const MIN_CARD = 24;

// x is ledge-local; falls is how far below the card there is for a piece to
// land on, or Infinity.
export type Icicle = { key: string; floor: number; x: number; length: number; width: number; falls: number; seed: number };

// How far below a card's bottom the nearest thing is, over a stretch of it
// (page x). Nothing, where something of the page hangs across the edge.
export function depthBelow(page: PageMap, base: number, left: number, right: number): number {
  const across = page.obstacles.filter((o) => o.right > left && o.left < right && o.bottom > base + 1);
  if (across.some((o) => o.top < base - 1 && o.bottom > base + 1 && !o.block)) return 0;
  return Math.min(Infinity, ...across.filter((o) => o.top >= base - 1).map((o) => o.top - base));
}

export function iciclesOn(id: number, floor: number, f: Ledge, page: PageMap, amount: number): Icicle[] {
  if (amount <= 0 || f.kind !== 'card' || f.base - f.y < MIN_CARD) return [];
  // Clear of the corners, where the card's bottom edge curves away.
  const inset = Math.max(INSET, (f.round ?? 0) + 8);
  const clusters = Math.max(0, Math.floor((f.right - f.left - 2 * inset) / CLUSTER_EVERY));
  return Array.from({ length: clusters }, (_, i) => i).flatMap((i) => {
    const seed = id * 43 + i * 19;
    const grown = clamp01((amount * 1.2 - hash(seed)) / 0.4);
    if (!grown) return [];
    const at = inset + CLUSTER_EVERY * (i + 0.25 + 0.5 * hash(seed + 1));
    const count = 2 + Math.floor(hash(seed + 2) * 4);
    const falls = depthBelow(page, f.base, f.left + at - 16, f.left + at + 16);
    if (falls < LEAST) return [];
    const main = Math.floor(count / 2);
    return Array.from({ length: count }, (_, k): Icicle => {
      const off = Math.abs(k - main);
      const wanted = LONGEST * grown * (0.55 + 0.45 * hash(seed + 3)) * (off ? 0.62 / off : 1) * (0.75 + 0.25 * hash(seed + 5 + k));
      return {
        key: `${id}:${i}:${k}`, floor, x: at + (k - main) * 5.4 + 1.6 * (hash(seed + 11 + k) - 0.5),
        length: Math.max(4, Math.min(wanted, falls - BELOW)), width: off ? 3.4 : 4.6, falls, seed: seed + k,
      };
    });
  });
}

// A tapering spike hanging from (0, 0), a little uneven.
export function spike(ice: Icicle): string {
  const w = ice.width / 2, bend = (hash(ice.seed + 21) - 0.5) * 1.4;
  const y = (k: number) => (ice.length * k).toFixed(1);
  return `M${-w} 0C${-w * 0.8} ${y(0.35)} ${bend - 0.7} ${y(0.7)} ${bend} ${y(1)}C${bend + 0.7} ${y(0.7)} ${w * 0.8} ${y(0.35)} ${w} 0Z`;
}

// --- Snapped off ------------------------------------------------------------

export const GRAVITY = 900;
const REGROW_FROM = 6000;
const REGROW = 9000;
// With nothing below to land on, a piece is let go of after this far.
const FALL = 260;
const REACH = 4;

// When each icicle was last snapped, by its key, until it has grown back.
type Snapped = ReadonlyMap<string, number>;
// What a cursor has done to them: those snapped, and the pieces on their way
// down to break on something.
export type Broken = { snapped: Snapped; dropping: readonly { ice: Icicle; lands: number }[] };
export const UNBROKEN: Broken = { snapped: new Map(), dropping: [] };

// How much of an icicle there is: all of it, none once snapped, then growing.
export const regrown = (at: number | undefined, now: number) => (at === undefined ? 1 : clamp01((now - at - REGROW_FROM) / REGROW));
const landsAfter = (ice: Icicle) => Math.sqrt((2 * (Math.min(ice.falls, FALL) - ice.length)) / GRAVITY) * 1000;

// Where a snapped piece is, below where it hung, until it lands.
export function falling(ice: Icicle, at: number | undefined, now: number): { drop: number; opacity: number } | null {
  if (at === undefined || now < at) return null;
  const lands = landsAfter(ice);
  if (now - at >= lands) return null;
  const drop = (GRAVITY * ((now - at) / 1000) ** 2) / 2;
  // With no floor to break on it fades as it goes.
  return { drop, opacity: ice.falls === Infinity ? 1 - (now - at) / lands : 1 };
}

// The icicles a stroke of the cursor passes through snap. With nothing below
// it a piece fades as it falls, and never lands.
export function snap(icicles: readonly Icicle[], floors: ReadonlyMap<number, Ledge>, broken: Broken, stroke: Segment): Broken {
  const { at } = stroke;
  const hit = icicles.filter((ice) => {
    const f = floors.get(ice.floor);
    if (!f || regrown(broken.snapped.get(ice.key), at) < 1) return false;
    const x = f.left + ice.x;
    return [0.15, 0.45, 0.75].some((k) => distance({ x, y: f.base + ice.length * k }, stroke.from, stroke.to) < REACH);
  });
  if (!hit.length) return broken;
  return {
    snapped: new Map([...broken.snapped, ...hit.map((ice) => [ice.key, at] as const)]),
    dropping: [...broken.dropping, ...hit.filter((ice) => ice.falls < Infinity).map((ice) => ({ ice, lands: at + landsAfter(ice) }))],
  };
}

// As they are by now: the pieces that have just broken on what was below
// them, and the rest, less any icicle that has grown back.
export function settle(broken: Broken, now: number): { broken: Broken; landed: Icicle[] } {
  if (!broken.snapped.size && !broken.dropping.length) return { broken, landed: [] };
  const landed = broken.dropping.filter((piece) => piece.lands <= now).map((piece) => piece.ice);
  const snapped = new Map([...broken.snapped].filter(([, at]) => regrown(at, now) < 1));
  if (!landed.length && snapped.size === broken.snapped.size) return { broken, landed };
  return { broken: { snapped, dropping: broken.dropping.filter((piece) => piece.lands > now) }, landed };
}

// --- Dripping ---------------------------------------------------------------

const SWELL = 900;
const MAX_DRIPS = 14;

// Those that drip in this much of a thaw.
export const dripping = (icicles: readonly Icicle[], drip: number) => icicles.filter((ice) => ice.width > 4 && hash(ice.seed + 31) < drip).slice(0, MAX_DRIPS);

// A drop at an icicle's tip: swelling there, then falling. y is below the
// card's bottom; null between drops.
export function dropAt(ice: Icicle, now: number): { y: number; r: number; opacity: number } | null {
  const period = 2600 + 3600 * hash(ice.seed + 32);
  const into = (now + period * hash(ice.seed + 33)) % period;
  if (into < SWELL) return { y: ice.length + 0.6, r: 0.5 + 0.9 * (into / SWELL), opacity: 0.9 };
  const fallen = (GRAVITY * ((into - SWELL) / 1000) ** 2) / 2;
  const room = Math.min(ice.falls, FALL) - ice.length;
  return fallen >= room ? null : { y: ice.length + fallen, r: 1.4, opacity: 0.9 * (1 - fallen / room) };
}
