import { describe, expect, it } from 'vitest';
import type { PageMap } from '../floors';
import { dashboardPage, MAIN, seeded } from '../test-scene';
import { bankOf, DRIFT, driftOf } from './art';
import { dayIndex, yearAt, type Year } from './calendar';
import { melting, reconcileFerns, standing, warmFerns } from './ledge/ferns';
import { reconcileFlowers, shownAs, type Flower } from './ledge/flowers';
import { picturesOf, liveOf } from './kits';
import { inPicture, placeLandmark } from './landmark';
import { aloft, breathe, brushLitter, reconcileLitter, scrapAt } from './ledge/litter';
import { partsOf } from './parts';
import type { Rgb } from '../colour';
import { bitsOf, highOf, lowOf, lured, moonOf, sunOf } from './sky/rail-sky';
import { spotsOn } from './ledge/spots';

const page = dashboardPage([], undefined, { main: MAIN });
const on = (date: string) => yearAt(dayIndex(date) ?? NaN);
const every = Array.from({ length: 366 }, (_, day) => yearAt(day));
const all = <T>(of: ReadonlyMap<number, readonly T[]>) => [...of.values()].flat();
const flowersOn = (date: string, p: PageMap = page) => reconcileFlowers(p.floors, p.obstacles, on(date));
const across = (id: number, x: number, y: number, dx = 12) => {
  const f = page.floors.get(id)!;
  return { from: { x: f.left + x - dx / 2, y: f.y - y }, to: { x: f.left + x + dx / 2, y: f.y - y }, at: 1000 };
};

describe('the flowers', () => {
  it('come one kind after another, from snowdrops to toadstools', () => {
    const most = (date: string) => {
      const kinds = all(flowersOn(date)).map((p) => p.kind);
      return [...new Set(kinds)].sort((a, b) => kinds.filter((k) => k === b).length - kinds.filter((k) => k === a).length)[0];
    };
    const dates = ['02-08', '02-25', '03-20', '04-22', '06-20', '09-16', '10-16'];
    expect(dates.map(most)).toEqual(['snowdrops', 'crocuses', 'daffodils', 'primroses', 'daisies', 'blackberries', 'toadstools']);
    expect(all(flowersOn('12-24'))).toEqual([]);
  });

  it('are as tall as there is room for, wherever the page puts something over them', () => {
    const chip = { left: 600, right: 900, top: 150, bottom: 164 };
    const p = dashboardPage([chip], undefined, { main: MAIN });
    const f = p.floors.get(3)!;
    const under = (flowersOn('03-20', p).get(3) ?? []).filter((b) => f.left + b.x > chip.left && f.left + b.x < chip.right);
    for (const b of under) expect(b.picture.height * b.scale).toBeLessThanOrEqual(f.y - chip.bottom);
  });

  it('open where a cursor brushes them in bud, never past the room they have, and close again', () => {
    const bud = all(flowersOn('02-04')).find((p) => p.opens)!;
    const brushed: Flower = { ...bud, at: 0 };
    expect(shownAs(bud, 500)).toBe(bud);
    const open = shownAs(brushed, 1000);
    expect(open.picture).toBe(bud.opens);
    expect(open.picture.height * open.scale).toBeLessThanOrEqual(bud.picture.height * bud.scale + 0.01);
    expect(shownAs(brushed, 60_000)).toBe(brushed);
  });
});

describe('leaves and petals', () => {
  const leaves = reconcileLitter(page.floors, page.obstacles, on('11-08'));
  const [id, some] = [...leaves].find(([, scraps]) => scraps.length > 2)!;

  it('lie where they fell until something moves them', () => {
    expect(all(leaves).length).toBeGreaterThan(20);
    expect(new Set(all(leaves).map((s) => s.kind))).toEqual(new Set(['leaves']));
    expect(reconcileLitter(page.floors, page.obstacles, { leaves: 0, petals: 0 })).toEqual(new Map());
    expect(reconcileLitter(page.floors, page.obstacles, on('11-08'), leaves)).toEqual(leaves);
  });

  it('fly up from a cursor, stay on their ledge, and stay where they land', () => {
    const blown = brushLitter(leaves, page.floors, page.obstacles, across(id, some[0].x, 4), seeded(3));
    const moved = blown.get(id)!.find((s) => s.key === some[0].key)!;
    expect(aloft(moved, 1100)).toBe(true);
    expect(scrapAt(moved, 1000).x).toBeCloseTo(some[0].x);
    expect(moved.x).toBeGreaterThanOrEqual(moved.lo);
    expect(moved.x).toBeLessThanOrEqual(moved.hi);
    expect(aloft(moved, 5000)).toBe(false);
    const again = reconcileLitter(page.floors, page.obstacles, on('11-08'), blown);
    expect(again.get(id)!.find((s) => s.key === moved.key)!.x).toBe(moved.x);
    expect(brushLitter(leaves, page.floors, page.obstacles, across(id, some[0].x, 200), seeded(3))).toBe(leaves);
  });

  it('are moved a few at a time by the wind, only in sight', () => {
    const blown = breathe(leaves, page.floors, page.obstacles, () => true, 1000, seeded(5));
    expect(all(blown).filter((s) => s.hop).length).toBeGreaterThan(0);
    expect(breathe(leaves, page.floors, page.obstacles, () => false, 1000, seeded(5))).toBe(leaves);
  });
});

describe('frost ferns', () => {
  const ferns = reconcileFerns(page.floors, page.obstacles, 1);
  it('grow in the cold, melt by a cursor and grow back', () => {
    expect(all(ferns).length).toBeGreaterThan(5);
    expect(all(reconcileFerns(page.floors, page.obstacles, 0.15))).toEqual([]);
    const [id, some] = [...ferns].find(([, ps]) => ps.length > 0)!;
    const warmed = warmFerns(ferns, page.floors, across(id, some[0].x, 8)).get(id)![0];
    expect(melting(warmed, 1100)).toBe(true);
    expect(standing(warmed, 1000)).toBe(1);
    expect(standing(warmed, 2500)).toBeLessThan(0.2);
    expect(standing(warmed, 12_000)).toBe(1);
  });
});

it('gives each spot along a ledge a place of its own, and the same one every time', () => {
  const f = page.floors.get(3)!;
  const spacing = { every: 30, least: 10, inset: 10, half: 8, salt: 1 };
  const spots = spotsOn(3, f, page.obstacles, spacing);
  expect(spots.length).toBeGreaterThan(5);
  expect(spotsOn(3, f, page.obstacles, spacing)).toEqual(spots);
  for (const s of spots) expect(s.x > s.run.lo && s.x < s.run.hi).toBe(true);
});

describe('the bank', () => {
  it('has a picture for every landmark in every season', () => {
    const pictures = (['burrow', 'pine', 'snowman'] as const).flatMap((kind) => (['spring', 'summer', 'autumn'] as const).map((bank) => bankOf(kind, bank)));
    expect(new Set(pictures).size).toBe(9);
  });

  it('comes out of the snow a stage at a time, and goes back under it', () => {
    expect(driftOf('pine', 0)).toBeNull();
    const stages = Array.from({ length: 101 }, (_, i) => driftOf('pine', i / 100));
    expect(new Set(stages).size).toBe(8);
    // Never the same stage twice over.
    expect(stages.slice(1).filter((s, i) => s !== stages[i])).toHaveLength(7);
  });

  it('puts the corner in the picture on the corner of the card', () => {
    const mark = placeLandmark(page, 7)!;
    expect(inPicture(mark, DRIFT.corner)).toEqual({ x: mark.x, y: mark.y });
  });
});

describe('what a day loads', () => {
  it('is only what is out on it', () => {
    const out = (year: Year) => Object.values(partsOf(year)).flat();
    const names = (date: string) => out(on(date)).map((p) => p.key.split(' ')[0]);
    expect(names('12-24')).toEqual(['robins']);
    expect(names('08-12')).toEqual(['sand']);
    expect(names('10-31')).toEqual(['embers', 'webs']);
    expect(Math.max(...every.map((year) => out(year).length))).toBeLessThanOrEqual(4);
  });

  it('has somebody to draw every animal and every kit', () => {
    for (const year of every) {
      const { under, over } = partsOf(year);
      const drawn = [...under, ...over].map((p) => p.animals);
      expect(drawn.filter((a) => a === 'troupe'), year.species).toHaveLength(1);
      expect(drawn.filter((a) => a === 'alone'), `${year.guest}`).toHaveLength(year.guest ? 1 : 0);
      expect(year.kit === 'none' || liveOf(year.kit) !== null || picturesOf(year.kit).length > 0).toBe(true);
    }
  });
});

describe("the rail's sky", () => {
  const sky = { width: 235, height: 300 };
  it('hangs the moon low and large for the harvest', () => {
    const [usual, harvest] = [moonOf(sky, 0, 0.5)!, moonOf(sky, 1, 0.5)!];
    expect(harvest.r).toBeGreaterThan(1.8 * usual.r);
    expect(harvest.y).toBeGreaterThan(usual.y + 60);
    expect(harvest.y + harvest.r).toBeLessThan(sky.height);
    expect(moonOf({ width: 235, height: 80 }, 0, 0.5)).toBeNull();
  });
  it('takes the sun and the moon up from one side and down the other, fading at the ground', () => {
    for (const orb of [(at: number | null) => sunOf(sky, at), (at: number | null) => moonOf(sky, 0, at)]) {
      const [rising, high, setting] = [orb(0)!, orb(0.5)!, orb(1)!];
      expect(rising.x).toBeLessThan(high.x);
      expect(high.x).toBeLessThan(setting.x);
      expect(high.y).toBeLessThan(rising.y - 150);
      expect([rising.opacity, setting.opacity]).toEqual([expect.closeTo(0), expect.closeTo(0)]);
      expect(high.opacity).toBeGreaterThan(0.8);
      expect(orb(null)).toBeNull();
    }
  });
  it('stays dark enough by day for the page around it', () => {
    const brightest = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    for (const year of every) expect(brightest(lowOf(year.horizon, 1))).toBeLessThan(0.52);
    expect(brightest(highOf(1))).toBeLessThan(0.32);
    expect(lowOf([27, 58, 76], 0)).toEqual([27, 58, 76]);
  });
  it('brings fireflies some of the way to a cursor, and leaves the rest', () => {
    expect(lured({ x: 100, y: 100 }, { x: 140, y: 100 }).x).toBeGreaterThan(105);
    expect(lured({ x: 100, y: 100 }, { x: 140, y: 100 }).x).toBeLessThan(140);
    expect(lured({ x: 10, y: 10 }, { x: 220, y: 200 })).toEqual({ x: 10, y: 10 });
    expect(bitsOf(7, { width: 235, height: 60 }, 1, 9)).toEqual([]);
  });
});
