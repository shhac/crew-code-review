import { describe, expect, it } from 'vitest';
import { IDENTITY, svgMatrix, transformPoint } from './affine';

const expectPoint = (transform: string, x: number, y: number, to: readonly [number, number]) => {
  const at = transformPoint(transform, x, y);
  expect(at[0], transform).toBeCloseTo(to[0], 9);
  expect(at[1], transform).toBeCloseTo(to[1], 9);
};

describe('svgMatrix', () => {
  it('leaves everything where it is with no transform', () => {
    expect(svgMatrix('')).toEqual(IDENTITY);
  });

  it('reads each operation as SVG does, with what it may leave out', () => {
    expect(svgMatrix('translate(3 4)')).toEqual([1, 0, 0, 1, 3, 4]);
    expect(svgMatrix('translate(3)')).toEqual([1, 0, 0, 1, 3, 0]);
    expect(svgMatrix('scale(2)')).toEqual([2, 0, 0, 2, 0, 0]);
    expect(svgMatrix('scale(2, -1)')).toEqual([2, 0, 0, -1, 0, 0]);
    expect(svgMatrix('matrix(1 2 3 4 5 6)')).toEqual([1, 2, 3, 4, 5, 6]);
    expectPoint('rotate(90)', 1, 0, [0, 1]);
    expectPoint('rotate(90 10 20)', 11, 20, [10, 21]);
  });

  it('applies a list from its right end', () => {
    expectPoint('translate(10 0) scale(2)', 3, 1, [16, 2]);
    expectPoint('scale(2) translate(10 0)', 3, 1, [26, 2]);
  });
});
