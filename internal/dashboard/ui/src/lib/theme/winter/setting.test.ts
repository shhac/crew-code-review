import { describe, expect, it } from 'vitest';
import type { PageMap } from '../floors';
import { clearOfContent, dashboardPage, MAIN, seeded } from '../test-scene';
import { createPeeker, faceOf, height, startle, stepPeeker, type Peeker } from './burrow';
import { FACES } from './art';
import { splitPage } from './guest';
import { over, placeLandmark } from './landmark';
import { homeOf, sceneryOf, seedOf } from './place';
import { settingFor } from './setting';

const page = dashboardPage([], undefined, { main: MAIN });
const HOMES = Array.from({ length: 60 }, (_, i) => i * 37 + 5);
const scrolled = (by: number): PageMap => ({
  ...page,
  floors: new Map([...page.floors].map(([id, f]) => [id, { ...f, y: f.y - by, base: f.base - by }])),
  obstacles: page.obstacles.map((o) => ({ ...o, top: o.top - by, bottom: o.bottom - by })),
  main: { ...MAIN, top: -by, bottom: MAIN.bottom - by },
});

describe('a machine of its own', () => {
  it('is the same every time, and different from the next', () => {
    expect(seedOf(1234, '/history')).toBe(seedOf(1234, '/history'));
    expect(new Set(HOMES.map((h) => seedOf(h, '/'))).size).toBeGreaterThan(55);
    expect(seedOf(1234, '/history')).not.toBe(seedOf(1234, '/'));
    // The largest seed there is still makes a usable one.
    expect(seedOf(2 ** 32 - 1, '/')).toBeLessThan(9000);
    expect(homeOf(2 ** 32 - 1)).toBeLessThan(100_000);
  });

  it('gives the ledges ids that do not depend on when they were first seen', () => {
    const again = { ...page, floors: new Map([...page.floors].map(([id, f]) => [id + 500, f])) };
    expect([...sceneryOf(again, 40).floors]).toEqual([...sceneryOf(page, 40).floors]);
    expect(sceneryOf(again, 40).ids.get(501)).toBe(sceneryOf(page, 40).ids.get(1));
  });

  it('has every landmark somewhere, on either side', () => {
    const marks = HOMES.map((h) => placeLandmark(page, h)!);
    expect(new Set(marks.map((m) => m.kind))).toEqual(new Set(['burrow', 'pine', 'snowman']));
    expect(new Set(marks.map((m) => m.side))).toEqual(new Set([-1, 1]));
  });
});

describe('the landmark', () => {
  it('stands on an outer corner, inside main and clear of content', () => {
    for (const h of HOMES) {
      const m = placeLandmark(page, h)!;
      expect(m.side < 0 ? m.floor : 6 - m.floor).toBe(2);
      expect(clearOfContent([over(m, m.scale)], page)).toBe(true);
    }
  });

  it('stays on its corner however the page is scrolled', () => {
    const still = placeLandmark(page, 7)!;
    for (const by of [40, 170, 400]) expect(placeLandmark(scrolled(by), 7)).toEqual({ ...still, y: still.y - by });
  });

  it('is smaller where there is less room beside the cards, and gone where there is none', () => {
    const narrow = (left: number) => placeLandmark({ ...page, main: { ...MAIN, left, right: 1310 } }, 7);
    expect(narrow(251)!.scale).toBe(1);
    expect(narrow(256)!.scale).toBe(0.85);
    expect(narrow(275)).toBeNull();
    expect(placeLandmark(dashboardPage(), 7)).toBeNull();
  });

  it('moves aside for text over the corner', () => {
    const blocked = dashboardPage([{ left: 320, right: 360, top: 165, bottom: 175 }, { left: 1240, right: 1290, top: 165, bottom: 175 }], undefined, { main: MAIN });
    expect(placeLandmark(blocked, 7)).toBeNull();
  });
});

describe('the guest', () => {
  it('gets one card to itself, which the others keep off', () => {
    const { host, guest, ledge } = splitPage(page, null);
    expect(guest!.floors.size).toBe(1);
    expect(host.floors.has(ledge!)).toBe(false);
    expect(host.floors.size).toBe(page.floors.size - 1);
    const f = page.floors.get(ledge!)!;
    expect(clearOfContent([{ left: f.left + 20, right: f.left + 40, top: f.y - 20, bottom: f.y }], host)).toBe(false);
  });

  it('keeps the ledge it has while that will do, and has none where ledges are few', () => {
    for (const id of [2, 3, 4]) expect(splitPage(page, id).ledge).toBe(id);
    const small = { ...page, floors: new Map([...page.floors].slice(0, 3)) };
    expect(splitPage(small, null)).toEqual({ host: small, guest: null, ledge: null });
  });

  it('comes only on the days there is one, and the setting is worked out once a measurement', () => {
    const alone = settingFor({ landmark: 1, guest: null }, 7);
    expect(alone(page).guest).toBeNull();
    expect(alone(page)).toBe(alone(page));
    const shared = settingFor({ landmark: 0, guest: 'fox' }, 7);
    expect(shared(page).landmark).toBeNull();
    const kept = shared(page).ledge;
    expect(shared(scrolled(10)).ledge).toBe(kept);
  });
});

describe('the fox in the burrow', () => {
  const home = { x: 250, y: 200 };
  const run = (from: Peeker, ms: number, at: number, cursor: { x: number; y: number } | null, rand = seeded(2)) =>
    Array.from({ length: ms / 16 }, (_, i) => at + i * 16).reduce((p, now) => stepPeeker(p, home, now, rand, cursor && { ...cursor, at: now }), from);

  it('looks out within a few seconds, and goes in again', () => {
    const peeker = run(createPeeker(0, seeded(2)), 3000, 0, null);
    expect(peeker.out).toBe(true);
    expect(height(peeker, peeker.since + 1000)).toBe(1);
    const states = Array.from({ length: 30 }, (_, i) => run(createPeeker(0, seeded(2)), 1000 * (i + 1), 0, null).out);
    expect(states).toContain(false);
    expect(states.lastIndexOf(false)).toBeGreaterThan(states.indexOf(true));
  });

  it('ducks from a cursor, and stays down while it is there', () => {
    const out = startle(createPeeker(0, seeded(2)), 0, seeded(2));
    const ducked = stepPeeker(out, home, 500, seeded(2), { x: 260, y: 205, at: 500 });
    expect(ducked.out).toBe(false);
    expect(height(ducked, 700)).toBe(0);
    expect(run(ducked, 20_000, 500, { x: 290, y: 205 }).out).toBe(false);
    expect(run(ducked, 20_000, 500, { x: 900, y: 205 }).since).toBeGreaterThan(500);
  });

  it('watches a cursor that keeps its distance, whichever way the drift is turned', () => {
    const p = { ...createPeeker(0, seeded(2)), out: true, blink: 1e9 };
    const right = { x: 400, y: 200, at: 0 }, left = { x: 100, y: 200, at: 0 };
    expect([faceOf(p, home, 0, right, false), faceOf(p, home, 0, left, false)]).toEqual([FACES.right, FACES.left]);
    expect(faceOf(p, home, 0, right, true)).toBe(FACES.left);
    expect(faceOf(p, home, 0, null, false)).toBe(FACES.ahead);
    expect(faceOf(startle(p, 0, seeded(1)), home, 100, right, false)).toBe(FACES.cocked);
  });
});
