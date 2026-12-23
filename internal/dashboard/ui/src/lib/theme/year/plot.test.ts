import { expect, it } from 'vitest';
import { plotOf } from './plot';

const shelf = { left: 18, right: 218, top: 400, bottom: 700 };
const column = { left: 0, right: 236, top: 0, bottom: 900 };
const foot = { left: 18, right: 218, top: 726, bottom: 880 };

it('fills the column down to its foot, with a card round what is under the shelf', () => {
  const plot = plotOf(shelf, column, [foot]);
  expect([plot.left, plot.right, plot.bottom]).toEqual([-18, 218, 500]);
  // The card is in the plot's coordinates, and all of what it holds is on it.
  const held = { left: foot.left, right: foot.right, top: foot.top - 390, bottom: foot.bottom - 390 };
  expect(plot.card!.left).toBeLessThan(held.left);
  expect(plot.card!.right).toBeGreaterThan(held.right);
  expect(plot.card!.top).toBeLessThan(held.top);
  expect(plot.card!.bottom).toBeGreaterThan(held.bottom);
  expect(plot.ground).toBe(plot.card!.top);
});

it('follows a column of another width, padding and contents', () => {
  const wide = plotOf({ left: 300, right: 640, top: 100, bottom: 300 }, { left: 296, right: 644, top: 0, bottom: 420 }, [
    { left: 300, right: 400, top: 310, bottom: 330 }, { left: 0, right: 0, top: 0, bottom: 0 }, { left: 300, right: 640, top: 340, bottom: 418 },
  ]);
  expect(wide.card!.left).toBeGreaterThanOrEqual(4);
  expect(wide.card!.right).toBeLessThanOrEqual(348 - 4);
  expect(wide.card!.bottom).toBeLessThanOrEqual(wide.bottom - wide.top - 4);
});

it('stands on the foot of the shelf where nothing is under it', () => {
  const plot = plotOf(shelf, column, []);
  expect(plot.card).toBeNull();
  expect(plot.ground).toBe(310);
});
