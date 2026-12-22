import { beforeEach, expect, it, vi } from 'vitest';
import { flightRoute } from './flight-route';
import { advanceBird, answer, createBird, position, type Scene } from './robin';

// Finding a clear way is the one slow thing a robin does, and it does it in
// the middle of a frame, so how often it may try is held here.
vi.mock('./flight-route', async (original) => ({ ...await original<typeof import('./flight-route')>(), flightRoute: vi.fn(() => null) }));
const tries = vi.mocked(flightRoute);
beforeEach(() => { tries.mockClear(); });

const scene: Scene = {
  floors: new Map([200, 400, 600].map((y, i) => [i + 1, { left: 100, right: 1300, y, base: y + 60, room: 100, headroom: Infinity }])),
  obstacles: [], width: 1440, height: 900,
};
const rand = () => 0.5;
const bird = { ...createBird(scene, 0, rand), restUntil: 0, flightAt: 0 };

it('tries only so many places when it feels like a flight, and rests if none will do', () => {
  const after = advanceBird(bird, scene, 100, rand);
  expect(tries.mock.calls.length).toBeGreaterThan(0);
  expect(tries.mock.calls.length).toBeLessThanOrEqual(6);
  const hemmed = advanceBird(bird, { ...scene, obstacles: [{ left: 0, right: 60, top: 0, bottom: 1 }] }, 100, rand);
  expect(after.action?.kind).toBe('hop');
  expect(hemmed.action?.kind).toBe('hop');
});

it('tries harder to get away from a cursor, within reason', () => {
  const here = position(bird.perch!, scene);
  const stroke = { from: { x: here.x - 20, y: here.y }, to: { x: here.x - 10, y: here.y }, at: 100 };
  advanceBird({ ...bird, escapeHops: 2, nearAt: 50 }, scene, 100, rand, stroke);
  expect(tries.mock.calls.length).toBeGreaterThan(6);
  expect(tries.mock.calls.length).toBeLessThanOrEqual(14);
});

it('tries a few perches by whatever there is to see', () => {
  answer(bird, scene, 100, rand, { x: 900, y: 500 });
  expect(tries.mock.calls.length).toBeGreaterThan(0);
  expect(tries.mock.calls.length).toBeLessThanOrEqual(4);
});
