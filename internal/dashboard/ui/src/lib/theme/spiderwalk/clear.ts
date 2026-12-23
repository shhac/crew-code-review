// Keeping the spiders off the page's controls. A button's label and a box's
// placeholder tell a person what to do, so a spider may pass over anything
// else on the page but never in front of those: it takes only the ways that
// are clear of them.
import { type Box, grow, meets } from '../box';
import { rotate } from '../math';
import type { Point } from '../pointer';
import type { Pose } from './model';

// Further than any part of a spider reaches from its feet or its tie, however
// the drawing is turned.
const AROUND = 54;
// How far to the side a swinging thread carries a spider, per px of thread.
export const SWAY_SPREAD = 0.06;

// The outline of each drawing about its feet or its tie: outstretched feet,
// arched knees and back when walking; legs to either side and the head at the
// bottom when hanging.
const OUTLINE: Record<Pose['drawing'], readonly Point[]> = {
  walk: [[-37, 1], [-32, -30], [0, -38], [32, -30], [37, 1]].map(([x, y]) => ({ x, y })),
  hang: [[0, -4], [-31, 10], [-31, 38], [0, 48], [31, 38], [31, 10]].map(([x, y]) => ({ x, y })),
};

function drawnBox(p: Pose): Box {
  const at = OUTLINE[p.drawing].map((o) => rotate({ x: p.x + o.x, y: p.y + o.y }, p, p.rotate));
  const xs = at.map((o) => o.x);
  const ys = at.map((o) => o.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

// Whether a spider drawn like this is in front of a control.
export function overControl(p: Pose, controls: readonly Box[] = []): boolean {
  if (controls.length === 0) return false;
  const box = drawnBox(p);
  return controls.some((c) => meets(box, c));
}

// The part of from..to, as shares of the way, that lies between lo and hi.
function within(from: number, to: number, lo: number, hi: number): [number, number] {
  if (from === to) return from > lo && from < hi ? [0, 1] : [1, 0];
  const a = (lo - from) / (to - from);
  const b = (hi - from) / (to - from);
  return [Math.max(0, Math.min(a, b)), Math.min(1, Math.max(a, b))];
}

// Whether a spider can go straight from one point to another without passing
// in front of a control. A swinging one spreads out the further it gets from
// where its thread is tied, so it says how much.
export function clearWay(controls: readonly Box[] = [], from: Point, to: Point, swinging?: { tie: Point }): boolean {
  return !controls.some((c) => {
    const near = grow(c, AROUND);
    const spread = swinging ? Math.max(0, near.bottom - swinging.tie.y) * SWAY_SPREAD : 0;
    const across = within(from.x, to.x, near.left - spread, near.right + spread);
    const down = within(from.y, to.y, near.top, near.bottom);
    return Math.max(across[0], down[0]) < Math.min(across[1], down[1]);
  });
}
