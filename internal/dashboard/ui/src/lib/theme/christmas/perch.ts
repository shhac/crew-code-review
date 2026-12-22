import type { Ledge } from '../floors';

export type Perch = { floor: number; x: number; dir: 1 | -1 };
export const ROBIN = { width: 128 * .35, height: 112 * .35, anchorX: 64 * .35, anchorY: 102.1 * .35 };

// The bird model checks local text/control clearance before choosing or
// traversing a perch. Whole-ledge room is only used to limit the snow height.
// The headroom is up to whatever ledge is above, and the one above a page's
// first cards is the thin rule under its heading: a robin stands in front of
// that, as long as it is clear of the text and the controls over it. Between
// two cards the upper card is itself in the way.
const HEADROOM = 20;
function eligible(f: Ledge, width: number, height: number, x: number): boolean {
  const px = f.left + x;
  return [f.left, f.right, f.y, width, height, x].every(Number.isFinite)
    && f.headroom >= HEADROOM && f.y >= 42 && f.y <= height - 12
    && x >= 24 && x <= f.right - f.left - 24 && px >= 24 && px <= width - 24;
}

// Retain a local offset while safe. Layout changes relocate without a journey.
export function choosePerch(floors: ReadonlyMap<number, Ledge>, width: number, height: number, previous: Perch | null = null): Perch | null {
  const held = previous && floors.get(previous.floor);
  if (previous && held && eligible(held, width, height, previous.x)) return previous;
  for (const [id, f] of floors) {
    for (const dir of [1, -1] as const) {
      const x = dir === 1 ? Math.max(24, 24 - f.left) : Math.min(f.right - f.left - 24, width - 24 - f.left);
      if (eligible(f, width, height, x)) return { floor: id, x, dir };
    }
  }
  return null;
}
