import { smooth } from '../math';
import { hash } from '../seed';
import type { SkySize } from '../sky';

// The northern lights in the rail's sky: three curtains of rays that hang to
// a rippling foot and fade upward, coloured from one slow cycle. Kept
// deliberately calm: everything changes over many seconds, nothing jumps,
// and no curtain is ever more than PEAK opaque.

export type Rgb = readonly [number, number, number];
// Green, teal, violet, and round again.
const STOPS: readonly Rgb[] = [[111, 245, 176], [95, 224, 224], [180, 140, 255]];
const CYCLE = 48000;
// Reduced motion holds every aurora colour at this moment.
export const STILL = 0;
export const PEAK = 0.62;

// The cycle's colour at now, eased between stops. A pure function of time, so
// the shelf's sky and the page's frost agree without talking to each other.
export function auroraRgb(now: number): Rgb {
  const t = ((now / CYCLE) % 1 + 1) % 1 * STOPS.length;
  const i = Math.floor(t);
  const a = STOPS[i], b = STOPS[(i + 1) % STOPS.length];
  return mixRgb(a, b, (1 - Math.cos(Math.PI * (t - i))) / 2);
}

// k of the way from a to b, channel by channel.
export function mixRgb(a: Rgb, b: Rgb, k: number): Rgb {
  const mix = (c: 0 | 1 | 2) => Math.round(a[c] + (b[c] - a[c]) * k);
  return [mix(0), mix(1), mix(2)];
}

export const rgb = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;

// A curtain is a row of narrow folds side by side, each lit from nothing at
// its top to its brightest near its foot and out again, so no edge of it is
// ever a line across the sky.
export type Fold = { x: number; width: number; y: number; height: number; opacity: number };
export type Curtain = { colour: string; opacity: number; folds: Fold[] };

// Each curtain's shape and pace: where its lower edge hangs (as a share of
// the sky's height), how tall its rays are, how far it ripples, and how fast.
const CURTAINS = [
  { base: 0.5, rays: 0.42, ripple: 9, wave: 150, drift: 9000, breathe: 9000, phase: 0 },
  { base: 0.64, rays: 0.36, ripple: 7, wave: 110, drift: 13000, breathe: 13000, phase: 2.1 },
  { base: 0.78, rays: 0.3, ripple: 6, wave: 190, drift: 17000, breathe: 17000, phase: 4.2 },
];

export function curtains(sky: SkySize, now: number): Curtain[] {
  const lit = rays(sky, now);
  return CURTAINS.map((c, n) => {
    const swing = (2 * Math.PI * now) / c.drift + c.phase;
    const edge = (x: number) => sky.height * c.base + c.ripple * (Math.sin((2 * Math.PI * x) / c.wave + swing) + 0.4 * Math.sin((2 * Math.PI * x) / (c.wave * 0.45) - swing * 1.3));
    // The rays' tops wave less than the edge, which reads as folds.
    const top = (x: number) => edge(x) - sky.height * c.rays * (0.85 + 0.15 * Math.sin((2 * Math.PI * x) / (c.wave * 0.7) + swing * 0.6));
    const opacity = PEAK * (0.6 + 0.4 * Math.sin((2 * Math.PI * now) / c.breathe + c.phase));
    const folds = lit.map(({ x, width, opacity: ray }): Fold => {
      const at = x + width / 2, y = Math.max(0, top(at));
      return { x, width, y, height: Math.min(sky.height, edge(at)) - y, opacity: ray * thinning(at / sky.width) };
    });
    return { folds, colour: rgb(auroraRgb(now + (n * CYCLE) / 9)), opacity };
  });
}

// The curtains thin out toward the sides of the sky rather than stop there.
const SIDES = 0.22;
const thinning = (across: number) => smooth(Math.min(1, across / SIDES, (1 - across) / SIDES));

// The rays inside the curtains, each shimmering on its own slow beat, so they
// never line up into a regular pattern. They run into each other: the light
// at any place is a mix of the rays either side of it, so none has an edge.
type Ray = { x: number; width: number; opacity: number };
const COLUMN = 2;
const RAY = { least: 5, most: 13 };

export function rays(sky: SkySize, now: number): Ray[] {
  const lit = raysAcross(sky.width).map(({ x, seed }) => {
    const beat = 4000 + 7000 * hash(seed + 1);
    const glow = 0.5 + 0.5 * Math.sin((2 * Math.PI * now) / beat + 6.3 * hash(seed + 2));
    return { x, opacity: 0.25 + 0.75 * hash(seed + 4) * (0.45 + 0.55 * glow) };
  });
  return Array.from({ length: Math.ceil(sky.width / COLUMN) }, (_, i) => {
    const x = i * COLUMN, width = Math.min(COLUMN, sky.width - x);
    const next = Math.max(1, lit.findIndex((r) => r.x > x));
    const a = lit[next - 1], b = lit[next];
    return { x, width, opacity: a.opacity + (b.opacity - a.opacity) * smooth((x - a.x) / (b.x - a.x)) };
  });
}

// Where the rays stand, the last of them past the sky's far side.
function raysAcross(sky: number): { x: number; seed: number }[] {
  const most = Math.ceil(sky / RAY.least) + 2;
  return Array.from({ length: most }, (_, i) => i * 7.31).reduce<{ x: number; seed: number }[]>((placed, seed) => {
    const last = placed.at(-1);
    if (last && last.x > sky) return placed;
    return [...placed, { x: last ? last.x + RAY.least + (RAY.most - RAY.least) * hash(seed + 3) : 0, seed }];
  }, []);
}

// How the light runs down a ray, from its top (0) to its foot (1): a long
// faint fade, brightest in a narrow band just off the foot, and out.
const DOWN: readonly (readonly [at: number, light: number])[] = [[0, 0], [0.45, 0.2], [0.78, 0.55], [0.92, 1], [1, 0]];

// Draws the curtains on a canvas that is scale of the sky's size: drawn small
// and shown large, it is soft all through for a fraction of the cost.
export function drawCurtains(ctx: CanvasRenderingContext2D, shown: readonly Curtain[], scale: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalCompositeOperation = 'lighter';
  shown.forEach((c) => {
    const down = ctx.createLinearGradient(0, 0, 0, 1);
    DOWN.forEach(([at, light]) => down.addColorStop(at, c.colour.replace('rgb(', 'rgba(').replace(')', `, ${light})`)));
    ctx.fillStyle = down;
    c.folds.forEach((f) => {
      ctx.globalAlpha = c.opacity * f.opacity;
      ctx.setTransform(f.width * scale, 0, 0, f.height * scale, f.x * scale, f.y * scale);
      ctx.fillRect(0, 0, 1, 1);
    });
  });
}
