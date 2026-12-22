import type { Ledge } from './floors';

// A card's top is flat only between its corners. Whatever lies along all of
// it (snow, frost, a drift) follows the curve at each end, read from the card
// as it is, so nothing hangs over a corner of any size.

type Edge = Pick<Ledge, 'left' | 'right' | 'round'>;

// How far the card's surface is below its top line at ledge-local x.
export function dropAt({ left, right, round = 0 }: Edge, x: number): number {
  const into = Math.min(x, right - left - x);
  if (into >= round) return 0;
  return round - Math.sqrt(Math.max(0, round ** 2 - (round - Math.max(0, into)) ** 2));
}

// How far in from each end the surface is level enough to hold anything: past
// half way round the corner.
export const steepTo = ({ round = 0 }: Pick<Ledge, 'round'>): number => round * (1 - Math.SQRT1_2);

// A box with corners this round, as a path.
export function roundedBox({ left, right, round = 0 }: Edge, top: number, bottom: number): string {
  const r = Math.min(round, (right - left) / 2, (bottom - top) / 2);
  const turn = (x: number, y: number) => `A${r} ${r} 0 0 1 ${x} ${y}`;
  return `M${left + r} ${top}H${right - r}${turn(right, top + r)}V${bottom - r}${turn(right - r, bottom)}H${left + r}${turn(left, bottom - r)}V${top + r}${turn(left + r, top)}Z`;
}
