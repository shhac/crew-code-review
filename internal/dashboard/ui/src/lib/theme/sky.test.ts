import { describe, expect, it } from 'vitest';
import { measureRailAir } from './sky';

const rect = (top: number, bottom: number) => ({ getBoundingClientRect: () => ({ left: 10, top, bottom }) });
const shelf = (top: number, navBottom: number, shown = true) => ({
  ...rect(top, 700), clientWidth: 220, offsetParent: shown ? {} : null, previousElementSibling: rect(0, navBottom),
});

describe('measureRailAir', () => {
  it('is the shelf, clear of the nav above it', () => {
    expect(measureRailAir(shelf(420, 400))).toEqual({ left: 10, top: 420, width: 220, height: 280 });
    expect(measureRailAir(shelf(405, 400))).toEqual({ left: 10, top: 416, width: 220, height: 284 });
  });

  it('never goes negative', () => {
    expect(measureRailAir(shelf(690, 695))).toMatchObject({ height: 0 });
  });

  it('is absent while the shelf is hidden or has nothing above it', () => {
    expect(measureRailAir(shelf(600, 400, false))).toBeNull();
    expect(measureRailAir({ ...shelf(600, 400), previousElementSibling: null })).toBeNull();
    expect(measureRailAir(null)).toBeNull();
  });
});
