import { mixRgb, rgb, type Rgb } from '../../colour';
import { apart, clamp01, mix, smooth } from '../../math';
import type { Point } from '../../pointer';
import { hash } from '../../seed';
import type { SkySize } from '../../sky';

// The night over the rail: stars, a constellation, a moon and the weather,
// all placed by the installation's seed, so no two machines have quite the
// same sky.

type Star = Point & { r: number; beat: number; delay: number };
const STARS = 26;
const EDGE = 12;

// Thinning toward the ground, where the glow is.
export function starsOf(home: number, sky: SkySize, amount: number): Star[] {
  return Array.from({ length: Math.round(STARS * amount) }, (_, i) => {
    const seed = home + i * 17;
    return {
      x: EDGE + (sky.width - 2 * EDGE) * hash(seed), y: 6 + (sky.height * 0.75) * hash(seed + 1) ** 1.4,
      r: 0.5 + 0.7 * hash(seed + 2), beat: 2.5 + 3 * hash(seed + 3), delay: -6 * hash(seed + 4),
    };
  });
}

const PATTERN = 5;
const SPAN = 96;
const TALL = 44;
// The sky has to be this much deeper than the tree is tall to hold one.
const OVER = 86;

// A few brighter stars across the open sky, joined up in the order they
// come, with one line off to the side.
export function constellationOf(home: number, sky: SkySize, treetop: number): { stars: Point[]; lines: [Point, Point][] } | null {
  if (treetop < OVER || sky.width < 160) return null;
  const count = PATTERN + Math.floor(hash(home + 61) * 3);
  const left = 18 + 18 * hash(home + 62), top = 22 + Math.min(40, (treetop - OVER) * hash(home + 63));
  const stars = Array.from({ length: count }, (_, i): Point => ({
    x: left + (SPAN * i) / (count - 1) + 9 * (hash(home + 70 + i) - 0.5), y: top + TALL * hash(home + 90 + i),
  }));
  const spur = 1 + Math.floor(hash(home + 64) * (count - 3));
  const chain = stars.slice(1).map((s, i): [Point, Point] => [stars[i], s]);
  return { stars, lines: [...chain, [stars[spur], stars[spur + 2]]] };
}

// The sun and the moon each cross the sky on an arc, up out of the ground
// at one side and down into it at the other, coming and going as they do.
type Orb = Point & { r: number; colour: string; opacity: number };
const LOWEST = 14;
const HIGHEST = 34;
const BESIDE = 22;
function arc(sky: SkySize, across: number, peak: number): Point & { up: number } {
  const up = Math.sin(Math.PI * clamp01(across));
  return { x: mix(BESIDE, sky.width - BESIDE, across), y: mix(sky.height - LOWEST, HIGHEST, up * peak), up };
}
const RISEN = 0.16;
// A sky this shallow holds neither.
const SHALLOW = 110;

// The sun is ruddy near the ground and never bright: the page is a dark one.
const HIGH_SUN: Rgb = [252, 226, 156];
const LOW_SUN: Rgb = [246, 158, 96];
export function sunOf(sky: SkySize, across: number | null): Orb | null {
  if (across === null || sky.height < SHALLOW) return null;
  const { x, y, up } = arc(sky, across, 1);
  return { x, y, r: mix(14, 11, up), colour: rgb(mixRgb(LOW_SUN, HIGH_SUN, smooth(up))), opacity: 0.95 * smooth(up / RISEN) };
}

// The harvest moon is low, large and ruddy; harvest is how far it is to that,
// 0 for a moon of any other month.
const PALE: Rgb = [243, 234, 208];
const RUDDY: Rgb = [250, 186, 104];
export function moonOf(sky: SkySize, harvest: number, across: number | null): Orb | null {
  if (across === null || sky.height < SHALLOW) return null;
  const { x, y, up } = arc(sky, across, mix(1, 0.55, smooth(harvest)));
  return { x, y, r: mix(12, 25, smooth(harvest)), colour: rgb(mixRgb(PALE, RUDDY, harvest)), opacity: smooth(up / RISEN) };
}

// The sky's colours: the season's own by night, and by day a blue with some
// of the season still in it, dim enough for the page around it.
const HIGH_NIGHT: Rgb = [21, 42, 58];
const HIGH_DAY: Rgb = [44, 84, 110];
const LOW_DAY: Rgb = [96, 138, 154];
export const highOf = (light: number): Rgb => mixRgb(HIGH_NIGHT, HIGH_DAY, light);
export const lowOf = (horizon: Rgb, light: number): Rgb => mixRgb(horizon, LOW_DAY, 0.7 * light);

// The lit part of the moon about its own middle: round one side, and back
// along the edge of the dark.
export function moonPath(r: number, lit: number, waxing: boolean): string {
  const shade = r * Math.abs(1 - 2 * lit);
  const out = waxing ? 1 : 0;
  const back = lit < 0.5 === waxing ? 0 : 1;
  return `M0 ${-r}A${r} ${r} 0 0 ${out} 0 ${r}A${shade.toFixed(2)} ${r} 0 0 ${back} 0 ${-r}Z`;
}

// size is in whole pixels, and so is x, so each is drawn round.
type Flake = { x: number; size: number; fall: number; delay: number; drift: number };
const FLAKES = 22;
export function flakesOf(home: number, sky: SkySize, amount: number): Flake[] {
  return Array.from({ length: sky.height < 60 ? 0 : Math.round(FLAKES * amount) }, (_, i) => {
    const seed = home + 200 + i * 13;
    const fall = 9 + 8 * hash(seed + 1);
    return { x: Math.round(6 + (sky.width - 12) * hash(seed)), size: 2 + Math.floor(2.4 * hash(seed + 2)), fall, delay: -fall * hash(seed + 3), drift: 24 * (hash(seed + 4) - 0.5) };
  });
}

// --- Weather ----------------------------------------------------------------

// So many of a thing that drifts, falls or flies by, each with three seeded
// values to be placed and paced by. None in a sky too low to hold any.
export type Bit = { i: number; a: number; b: number; c: number };
export function bitsOf(home: number, sky: SkySize, salt: number, count: number): Bit[] {
  return Array.from({ length: sky.height < 90 ? 0 : Math.round(count) }, (_, i) => {
    const seed = home + salt + i * 11;
    return { i, a: hash(seed), b: hash(seed + 1), c: hash(seed + 2) };
  });
}

// Fireflies come some of the way to a cursor among them.
const DRAWN_TO = 110;
export function lured(at: Point, cursor: Point | null): Point {
  const away = cursor ? apart(at, cursor) : Infinity;
  if (!cursor || away > DRAWN_TO) return at;
  const k = 0.6 * (1 - away / DRAWN_TO);
  return { x: mix(at.x, cursor.x, k), y: mix(at.y, cursor.y, k) };
}
