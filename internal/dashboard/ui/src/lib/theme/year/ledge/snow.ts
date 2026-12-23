import { dropAt, steepTo } from '../../corners';
import type { Ledge } from '../../floors';
import { clamp01 } from '../../math';
import { hash } from '../../seed';

// drop is how far the card's surface is below its top line there, round a
// corner; least what always stays there, banked against something.
export type Sample = { x: number; depth: number; drop?: number; least?: number };
export function footClearance(x: number, feet?: number | readonly number[]): number {
  const offsets = feet === undefined ? [] : typeof feet === 'number' ? [feet] : feet;
  const distance = Math.min(...offsets.map(foot => Math.abs(x - foot)));
  return clamp01((distance - 10) / 9);
}

// Snow lies in rounded lumps that run into each other, as deep as a card's
// gap or a heading's foot has room for.
const DEEPEST = { card: 12, heading: 6 } as const;
const LUMP_EVERY = 34;
const WIDEST = 44;
const EDGE = 3;
// How much of the winter's snow it takes to bring a lump to its full height
// once it starts to show.
const HEAPING = 0.35;

// Each lump's place, size, and how early the snow gives out there: its share
// of the winter's snow, so a thaw leaves patches rather than a thinner line.
function lumpsOn(id: number, length: number, amount: number) {
  return Array.from({ length: Math.ceil((length + WIDEST) / LUMP_EVERY) }, (_, i) => {
    const seed = id * 29 + i * 7;
    const bare = hash(seed + 4) < 0.14;
    const heaped = bare ? 0 : clamp01((amount * (1 + HEAPING) - hash(seed + 3)) / HEAPING);
    return { at: LUMP_EVERY * (i + 0.2 + 0.6 * hash(seed)), half: 18 + (WIDEST - 18) * hash(seed + 1), height: heaped * (0.4 + 0.6 * hash(seed + 2)) };
  }).filter((lump) => lump.height > 0);
}

export type Fall = {
  // 0 none to 1 the winter's deepest.
  amount?: number;
  // How deep it may be at x, for whatever hangs over that spot.
  clear?: (x: number) => number;
  // The least there is at x, where it is banked against something.
  bank?: (x: number) => number;
};

// Local sampling keeps the seeded shape fixed when a ledge scrolls or resizes.
export function snowProfile(id: number, floor: Ledge, { amount = 1, clear, bank }: Fall = {}): Sample[] {
  if (![floor.left, floor.right, floor.y].every(Number.isFinite) || Number.isNaN(floor.room)) return [];
  const start = Math.max(EDGE, steepTo(floor));
  const end = floor.right - floor.left - start;
  const most = Math.min(DEEPEST[floor.kind ?? 'card'], floor.room - 4);
  const cap = most * (0.5 + 0.5 * amount);
  if (end <= start || cap < 1 || amount <= 0) return [];
  const xs: number[] = [];
  for (let x = start; x < end; x += 2) xs.push(x);
  xs.push(end);
  const lumps = lumpsOn(id, end, amount);
  return xs.map((x) => {
    // Lumps joined by a high power's mean: the taller wins, softly.
    const heaped = lumps.reduce((sum, { at, half, height }) => {
      const across = (x - at) / half;
      return Math.abs(across) >= 1 ? sum : sum + (height * (1 - across * across) ** 0.8) ** 4;
    }, 0) ** 0.25;
    const taper = Math.sqrt(clamp01(Math.min((x - start) / 9, (end - x) / 9)));
    const banked = Math.min(most, bank?.(x) ?? 0);
    const lying = Math.max(cap * Math.min(1, heaped), banked);
    const depth = Math.min(lying, Math.max(0, clear?.(x) ?? Infinity)) * taper;
    const drop = dropAt(floor, x);
    return { x, depth, ...(drop && { drop }), ...(banked && { least: Math.min(banked, depth) }) };
  });
}

export function snowPath(samples: readonly Sample[]): string {
  if (!samples.length) return '';
  // Back along the surface it lies on: level but for the corners.
  const last = samples.length - 1;
  const under = samples.filter((s, i) => s.drop || i === 0 || i === last).reverse();
  return 'M' + samples.map((s) => `${s.x} ${(s.drop ?? 0) - s.depth}`).join(' L') + under.map((s) => ` L${s.x} ${s.drop ?? 0}`).join('') + ' Z';
}
