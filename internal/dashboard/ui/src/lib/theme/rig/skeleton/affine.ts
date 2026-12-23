import { degrees, rad } from '../../math';
import type { Point } from '../../pointer';
import type { Turn } from '../rig';

// SVG's [a b c d e f]: x' = a x + c y + e, y' = b x + d y + f.
export type Affine = readonly [number, number, number, number, number, number];

export const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];

// a then b, read as SVG reads a transform list: b is applied first.
const times = (a: Affine, b: Affine): Affine => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

// The matrices as a transform list writes them, left to right.
export const product = (...ms: readonly Affine[]): Affine => ms.reduce(times, IDENTITY);

export const applied = (m: Affine, p: Point): Point => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });

export const translate = (x: number, y: number): Affine => [1, 0, 0, 1, x, y];
// SVG's rotate: clockwise on screen, y being down.
export const rotate = (angle: number): Affine => {
  const c = Math.cos(rad(angle)), s = Math.sin(rad(angle));
  return [c, s, -s, c, 0, 0];
};
export const scale = (x: number, y: number): Affine => [x, 0, 0, y, 0, 0];

// The matrix undoing m.
export const inverse = (m: Affine): Affine => {
  const det = m[0] * m[3] - m[1] * m[2];
  const [a, b, c, d] = [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det];
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};

// What a matrix does without moving anything: the same about the origin.
export const linear = (m: Affine): Affine => [m[0], m[1], m[2], m[3], 0, 0];
// How far it turns the x axis (degrees).
export const angleOf = (m: Affine) => degrees(Math.atan2(m[1], m[0]));

// A Turn as transformOf draws it, without a squash.
export const turnMatrix = (turn: Turn): Affine =>
  product(translate(turn.dx + turn.pivot.x, turn.dy + turn.pivot.y), rotate(turn.angle), translate(-turn.pivot.x, -turn.pivot.y));

export const matrixText = (m: Affine) => `matrix(${m.join(' ')})`;

function operationMatrix(operation: string, numbers: readonly number[]): Affine {
  const [x, y = operation === 'scale' ? x : 0, z = 0] = numbers;
  if (operation === 'matrix') return [numbers[0], numbers[1], numbers[2], numbers[3], numbers[4], numbers[5]];
  if (operation === 'translate') return translate(x, y);
  if (operation === 'scale') return scale(x, y);
  // SVG's rotate about a point, (y, z).
  const [c, s] = rotate(x);
  return [c, s, -s, c, y * (1 - c) + z * s, z * (1 - c) - y * s];
}

// An SVG transform list as one matrix: what a picture drawn with it does,
// for exports and for checking where its joints land.
export const svgMatrix = (transform: string): Affine =>
  product(...[...transform.matchAll(/(translate|rotate|scale|matrix)\(([^)]+)\)/g)].map(([, operation, values]) => operationMatrix(operation, values.trim().split(/[ ,]+/).map(Number))));

export function transformPoint(transform: string, x: number, y: number): [number, number] {
  const p = applied(svgMatrix(transform), { x, y });
  return [p.x, p.y];
}
