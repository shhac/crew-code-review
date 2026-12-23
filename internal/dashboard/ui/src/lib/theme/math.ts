import type { Point } from './pointer';

// The small sums every animal and rig shares, kept in one place so a fix to
// one is a fix to all.

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const clamp01 = (t: number) => clamp(t, 0, 1);
// Smoothstep: eases in and out of 0 and 1, held there outside them.
export const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
// Which way a step of d goes; standing still counts as forward.
export const sign = (d: number): 1 | -1 => (d < 0 ? -1 : 1);
// Which way a move of dx across faces: that way, or the way it faced while
// the move is no more than `dead` across (nearly straight up or down).
export const facingFrom = (dx: number, dead: number, was: 1 | -1): 1 | -1 => (Math.abs(dx) > dead ? sign(dx) : was);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixPoint = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const degrees = (r: number) => (r * 180) / Math.PI;
// The part of a number past its whole one, 0 to 1: below nought too, where
// % would turn negative.
export const fract = (n: number) => n - Math.floor(n);
// `p` turned `angle` degrees about `pivot` (clockwise on the page, y down).
export function rotate(p: Point, pivot: Point, angle: number): Point {
  const a = (angle * Math.PI) / 180;
  const x = p.x - pivot.x, y = p.y - pivot.y;
  return { x: pivot.x + x * Math.cos(a) - y * Math.sin(a), y: pivot.y + x * Math.sin(a) + y * Math.cos(a) };
}
// How far apart two points are (pointer.ts's distance is to a stroke).
export const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
