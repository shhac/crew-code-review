import { describe, expect, it } from 'vitest';
import { BULBS, TREES } from './art';
import { liveOf, picturesOf } from './kits';
import { plotOf } from './plot';
import { yearAt } from './calendar';
import { inTree, standingOn } from './standing';

// A column with a card at its foot, as wide and as tall over it as given.
const columnOf = (width: number, over: number) =>
  plotOf({ left: 18, right: width - 18, top: 400, bottom: 400 + over }, { left: 0, right: width, top: 0, bottom: 900 }, [{ left: 18, right: width - 18, top: 410 + over, bottom: 560 + over }]);
const every = Array.from({ length: 366 }, (_, day) => yearAt(day));
const wideOf = (kit: (typeof every)[number]['kit']) => liveOf(kit)?.width ?? Math.max(0, ...picturesOf(kit).map((k) => k.width));

describe('what stands on the shelf', () => {
  it('is on the ledge and clear of each other on every day of the year, whatever the room', () => {
    for (const [width, over] of [[236, 420], [236, 200], [236, 130], [300, 420], [420, 300]]) {
      const plot = columnOf(width, over);
      for (const year of every) {
        const wide = wideOf(year.kit);
        const s = standingOn(plot, TREES[year.tree], wide);
        const half = (wide * s.kitScale) / 2;
        const where = `${year.day}: ${year.kit} by ${year.tree} in ${width}x${over}`;
        expect(s.trunk, where).toBeGreaterThan(s.edge.left);
        if (!wide) continue;
        expect(s.kitScale, where).toBeGreaterThan(0.5);
        expect(s.kitScale, where).toBeLessThanOrEqual(1);
        expect(s.kitAt - half, where).toBeGreaterThan(s.trunk);
        expect(s.kitAt + half, where).toBeLessThan(s.edge.right);
      }
    }
  });

  it('has a smaller tree in a short column, and none rather than a tiny one', () => {
    const tallIn = (over: number) => { const s = standingOn(columnOf(236, over), TREES.summer, 0); return s.treeless ? 0 : s.tall; };
    expect(tallIn(420)).toBe(150);
    expect(tallIn(120)).toBeLessThan(150);
    expect(tallIn(120)).toBeGreaterThan(75);
    expect(tallIn(70)).toBe(0);
  });

  it('keeps the ledge clear of plants where it stands, measured along the ledge', () => {
    const s = standingOn(columnOf(236, 420), TREES.summer, 100);
    const [roots, kit] = s.taken;
    expect(s.taken).toHaveLength(2);
    expect((roots.lo + roots.hi) / 2 + s.edge.left).toBeCloseTo(s.trunk);
    expect((kit.lo + kit.hi) / 2 + s.edge.left).toBeCloseTo(s.kitAt);
    expect(kit.hi - kit.lo).toBeCloseTo(100 * s.kitScale);
    expect(standingOn(columnOf(236, 420), TREES.summer, 0).taken).toHaveLength(1);
  });

  it('is nothing before there is anywhere to stand', () => {
    expect(standingOn(null, TREES.christmas, 100)).toMatchObject({ width: 0, height: 0, treeless: true });
  });

  it('hangs every light on the tree', () => {
    const s = standingOn(columnOf(236, 420), TREES.christmas, 0);
    const spots = BULBS.map(([x, y]) => inTree(s, TREES.christmas, TREES.christmas.height, { x, y }));
    expect(spots.filter((p) => Math.abs(p.x - s.trunk) > s.tall / 2 || p.y > s.height || p.y < s.height - s.tall)).toEqual([]);
  });
});
