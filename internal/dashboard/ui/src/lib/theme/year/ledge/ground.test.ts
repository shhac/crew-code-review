import { describe, expect, it } from 'vitest';
import { depth, wipeSnow } from './wipe';
import type { Ledge, PageMap } from '../../floors';
import { dashboardPage, seeded } from '../../test-scene';
import { dayIndex, yearAt } from '../calendar';
import { brushFlowers, nodOf } from './flowers';
import { BARE, hangIcicles, kicked, layGround, signatureOf, slumpAt, type Ground } from './ground';
import { bankedBy } from '../landmark';
import { depthBelow, dropAt, falling, regrown, settle, snap, UNBROKEN } from './icicles';
import { addFlecks, burst, fleckAt, MAX_FLECKS } from '../puffs';

const page = dashboardPage();
const on = (date: string) => yearAt(dayIndex(date) ?? 0);
const lay = (date: string, p: PageMap = page, old: Ground = BARE) => layGround(p.floors, p.obstacles, on(date), old);
const count = (of: ReadonlyMap<number, readonly unknown[]>) => [...of.values()].reduce((n, items) => n + items.length, 0);
const scrolled = (by: number): PageMap => ({
  ...page,
  floors: new Map([...page.floors].map(([id, f]) => [id, { ...f, y: f.y - by, base: f.base - by }])),
  obstacles: page.obstacles.map((o) => ({ ...o, top: o.top - by, bottom: o.bottom - by })),
});

describe('what lies on the ledges', () => {
  it('goes from snow, through snowdrops, to grass and crocuses', () => {
    const [christmas, thaw, spring] = [lay('12-24'), lay('02-03'), lay('02-27')];
    expect(count(christmas.snow)).toBeGreaterThan(0);
    expect(count(christmas.flowers) + count(christmas.grass) + count(christmas.litter)).toBe(0);
    expect(count(thaw.snow)).toBeGreaterThan(0);
    expect(count(thaw.flowers)).toBeGreaterThan(0);
    expect(count(spring.snow)).toBe(0);
    expect(count(spring.flowers)).toBeGreaterThan(count(thaw.flowers));
    expect(count(spring.grass)).toBeGreaterThan(0);
    expect(new Set([...spring.flowers.values()].flat().map((f) => f.kind))).toEqual(new Set(['snowdrops', 'crocuses']));
  });

  it('needs laying again for a page that changed, never for one that scrolled', () => {
    const now = signatureOf(page.floors, page.obstacles);
    const down = scrolled(37);
    expect(signatureOf(down.floors, down.obstacles)).toBe(now);
    const chip = dashboardPage([{ left: 700, right: 760, top: 168, bottom: 178 }]);
    expect(signatureOf(chip.floors, chip.obstacles)).not.toBe(now);
  });

  it('keeps the snow off anything hanging low over a ledge', () => {
    const chip = { left: 700, right: 760, top: 165, bottom: 176 };
    const p = dashboardPage([chip]);
    const f = p.floors.get(3)!;
    const under = (lay('12-31', p).snow.get(3) ?? []).filter((s) => f.left + s.x > chip.left && f.left + s.x < chip.right);
    expect(under.length).toBeGreaterThan(10);
    expect(Math.max(...under.map((s) => s.depth))).toBeLessThanOrEqual(f.y - chip.bottom - 3);
  });

  it('kicks snow up only where a stroke meets some', () => {
    const { snow } = lay('12-31');
    const f = page.floors.get(2)!;
    const deep = snow.get(2)!.find((s) => s.depth > 5)!;
    const over = (y: number) => ({ from: { x: f.left + deep.x - 5, y }, to: { x: f.left + deep.x, y }, at: 10 });
    expect(kicked(snow, page.floors, over(f.y - 4))?.floor).toBe(2);
    expect(kicked(snow, page.floors, over(f.y + 60))).toBeNull();
  });

  it('lets a deep lump in sight give way by itself', () => {
    const { snow } = lay('12-31');
    const spot = slumpAt(snow, page.floors, page, seeded(3));
    expect(spot).not.toBeNull();
    expect(spot!.at.y).toBeLessThan(page.floors.get(spot!.floor)!.y - 5);
    expect(slumpAt(new Map(), page.floors, page, seeded(3))).toBeNull();
  });

  it('sets the flowers a cursor passes nodding, and they come upright again', () => {
    const { flowers } = lay('02-20');
    const [id, some] = [...flowers].find(([, ps]) => ps.length > 1)!;
    const f = page.floors.get(id)!;
    const at = { x: f.left + some[0].x, y: f.y - 8 };
    const after = brushFlowers(flowers, page.floors, { from: { x: at.x - 6, y: at.y }, to: at, at: 1000 }).get(id)!;
    expect(Math.abs(nodOf(after[0], 1000))).toBeGreaterThan(5);
    expect(nodOf(after[0], 3000)).toBe(0);
    expect(after.at(-1)).toBe(some.at(-1));
    expect(brushFlowers(flowers, page.floors, { from: { x: 5, y: 700 }, to: { x: 9, y: 700 }, at: 1000 })).toBe(flowers);
  });
});

describe('icicles', () => {
  const icicles = hangIcicles(page.floors, page, 1);
  const under = (f: Ledge, gap: number) => dashboardPage([{ left: f.left, right: f.right, top: f.base + gap, bottom: f.base + gap + 200, block: true }]);

  it('hang from cards with clear page beneath, never into a gap between two', () => {
    expect(icicles.length).toBeGreaterThan(20);
    expect(icicles.every((ice) => ice.floor !== 1)).toBe(true);
    const f = page.floors.get(2)!;
    const crowded = under(f, 18);
    expect(hangIcicles(crowded.floors, crowded, 1).filter((ice) => ice.floor === 2)).toEqual([]);
    const near = under(f, 60);
    const over = hangIcicles(near.floors, near, 1).filter((ice) => ice.floor === 2);
    expect(over.length).toBeGreaterThan(0);
    expect(over.every((ice) => ice.length <= 60 - 14)).toBe(true);
  });

  it('are none in a card too shallow, or with no winter in it', () => {
    expect(hangIcicles(page.floors, page, 0)).toEqual([]);
    expect(depthBelow(dashboardPage([{ left: 300, right: 500, top: 390, bottom: 420 }]), 400, 310, 340)).toBe(0);
  });

  it('snap where a cursor passes through, fall and break, and grow back', () => {
    const f = page.floors.get(2)!;
    const p = under(f, 100);
    const all = hangIcicles(p.floors, p, 1);
    const ice = all.find((i) => i.floor === 2 && i.length > 12)!;
    const y = f.base + ice.length * 0.45;
    const through = (at: number) => ({ from: { x: f.left + ice.x - 3, y }, to: { x: f.left + ice.x + 3, y }, at });
    const broken = snap(all, p.floors, UNBROKEN, through(5000));
    const lands = broken.dropping.find((piece) => piece.ice === ice)!.lands;
    expect(broken.snapped.get(ice.key)).toBe(5000);
    expect(lands).toBeGreaterThan(5100);
    expect(falling(ice, 5000, lands - 1)!.drop).toBeCloseTo(100 - ice.length, 0);
    expect(falling(ice, 5000, lands + 1)).toBeNull();
    expect([regrown(5000, 6000), regrown(5000, 30_000)]).toEqual([0, 1]);
    // Already gone, it cannot be snapped again.
    expect(snap(all, p.floors, broken, through(6000))).toBe(broken);
  });

  it('break once each as they land, and are forgotten once grown back', () => {
    const f = page.floors.get(2)!;
    const p = under(f, 100);
    const all = hangIcicles(p.floors, p, 1).filter((i) => i.floor === 2);
    const y = f.base + 3;
    const broken = snap(all, p.floors, UNBROKEN, { from: { x: f.left, y }, to: { x: f.right, y }, at: 1000 });
    expect(broken.dropping).toHaveLength(all.length);
    expect(settle(broken, 1001)).toEqual({ broken, landed: [] });
    const down = settle(broken, 2000);
    expect(new Set(down.landed)).toEqual(new Set(all));
    expect(settle(down.broken, 2100)).toEqual({ broken: down.broken, landed: [] });
    expect(settle(down.broken, 15_999).broken.snapped.size).toBe(all.length);
    expect(settle(down.broken, 16_000).broken).toEqual(UNBROKEN);
  });

  it('fall away and fade where there is nothing to break on', () => {
    const all = icicles.filter((ice) => ice.falls === Infinity);
    const ice = all[0], f = page.floors.get(ice.floor)!, y = f.base + ice.length * 0.45;
    const broken = snap([ice], page.floors, UNBROKEN, { from: { x: f.left + ice.x - 3, y }, to: { x: f.left + ice.x + 3, y }, at: 0 });
    expect(broken.dropping).toEqual([]);
    expect(broken.snapped.has(ice.key)).toBe(true);
    expect(falling(ice, 0, 300)!.opacity).toBeLessThan(1);
  });

  it('drip from the tip down, never past what is below', () => {
    const f = page.floors.get(2)!;
    const p = under(f, 100);
    const ice = hangIcicles(p.floors, p, 1).find((i) => i.floor === 2 && i.width > 4)!;
    const drops = Array.from({ length: 600 }, (_, i) => dropAt(ice, i * 16)).filter((d) => d !== null);
    expect(drops.length).toBeGreaterThan(10);
    expect(Math.max(...drops.map((d) => d.y))).toBeLessThanOrEqual(100);
    expect(Math.min(...drops.map((d) => d.y))).toBeGreaterThanOrEqual(ice.length);
  });
});

describe('flecks', () => {
  it('stay under what is over them, never sink below where they started, and are few', () => {
    const rand = seeded(5);
    const flecks = addFlecks([], burst({ x: 100, y: 200 }, 14, 200, 0, rand), 0);
    expect(flecks).toHaveLength(MAX_FLECKS);
    for (const f of flecks) {
      for (let t = 0; t < 600; t += 16) {
        const at = fleckAt(f, t);
        if (!at) continue;
        expect(at.y - f.r).toBeGreaterThan(200 - 14);
        expect(at.y).toBeLessThanOrEqual(f.y);
      }
      expect(fleckAt(f, 600)).toBeNull();
    }
    expect(addFlecks(flecks, [], 700)).toEqual([]);
  });
});

it('keeps the snow banked against a drift, brushed or not, and lets it go as the drift does', () => {
  const [id, f] = [...page.floors].find(([, ledge]) => ledge.kind === 'card')!;
  const mark = { kind: 'burrow', floor: id, side: -1, scale: 1, x: f.left, y: f.y } as const;
  const bank = bankedBy(mark, f, 1);
  const { snow } = layGround(page.floors, page.obstacles, on('01-18'), BARE, new Map([[id, bank]]));
  const near = (samples: readonly { x: number }[] | undefined) => (samples ?? []).filter((s) => s.x > 12 && s.x < 40);
  const room = Math.min(12, f.room - 4);
  for (const s of near(snow.get(id))) expect(depth(snow.get(id)!.find((o) => o.x === s.x)!, 0)).toBeGreaterThanOrEqual(Math.min(room, bank(s.x)) - 0.01);
  const brushed = wipeSnow(snow, page.floors, { from: { x: f.left + 10, y: f.y - 3 }, to: { x: f.left + 60, y: f.y - 3 }, at: 5 });
  for (const s of brushed.get(id)!.filter((o) => o.x > 12 && o.x < 40)) expect(depth(s, 6)).toBeGreaterThanOrEqual(Math.min(room, bank(s.x)) - 0.01);
  // Less of a drift, less of a bank, and no further along.
  expect(bankedBy(mark, f, 0.5)(20)).toBeLessThan(bank(20));
  expect(bank(200)).toBe(0);
});
