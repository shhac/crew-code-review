import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Box } from './box';
import { measureFloors, measureObstacles, measureRenderedText } from './measure';
import { safeRoute, type Scene } from './christmas/robin';
import { fits } from './spiderwalk/model';
afterEach(() => vi.unstubAllGlobals());
const box = { left: 180, right: 220, top: 160, bottom: 175, width: 40, height: 15 };
it('reads card/chart/control bounds using a selector-sensitive fixture', () => {
  const fixtures = [
    { selector: 'main canvas', bounds: box },
    { selector: 'main input', bounds: { ...box, left: 300, right: 340 } },
    { selector: 'main canvas', bounds: { ...box, left: NaN } },
    { selector: 'main canvas', bounds: { ...box, width: 0, height: 0 } },
    { selector: 'main div', bounds: { ...box, left: 400, right: 440 } },
  ];
  const root = { querySelectorAll(s: string) {
    const selectors = s.split(',').map((part) => part.trim());
    return fixtures.filter((f) => selectors.includes(f.selector)).map((f) => ({ getBoundingClientRect: () => f.bounds }));
  } };
  expect(measureObstacles(root, () => [])).toEqual([box, fixtures[1].bounds]);
});

function textDocument(tag: string) {
  const parent = (visibility = 'visible', excluded = false) => ({ tagName: tag, visibility, closest: () => excluded ? {} : null });
  const nodes = [
    { textContent: 'standalone text', parentElement: parent(), rects: [box] },
    { textContent: 'wrapped line', parentElement: parent(), rects: [{ ...box, top: 180, bottom: 195 }] },
    { textContent: '   ', parentElement: parent(), rects: [box] },
    { textContent: 'hidden', parentElement: parent('hidden'), rects: [box] },
    { textContent: 'script', parentElement: parent('visible', true), rects: [box] },
    { textContent: 'display none', parentElement: parent(), rects: [] },
    { textContent: 'malformed', parentElement: parent(), rects: [{ ...box, right: NaN }] },
  ];
  let index = 0, selected = nodes[0];
  const doc = {
    querySelector: (s: string) => s === 'main' ? {} : null,
    querySelectorAll: () => [], // Text is outside any measured card/chart.
    createTreeWalker: (_root: unknown, kind: number) => {
      expect(kind).toBe(4);
      return { nextNode: () => nodes[index++] ?? null };
    },
    createRange: () => ({ selectNodeContents: (node: typeof selected) => { selected = node; }, getClientRects: () => selected.rects }),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('getComputedStyle', (el: ReturnType<typeof parent>) => ({ visibility: el.visibility, display: 'block' }));
}

it.each(['DIV', 'STRONG', 'SMALL', 'DT', 'DD', 'SUMMARY', 'CUSTOM-TEXT'])('blocks swept routes through rendered %s text outside cards', (tag) => {
  const scene: Scene = { floors: new Map(), obstacles: [], width: 500, height: 400 };
  const from = { x: 100, y: 200 }, to = { x: 300, y: 200 };
  expect(safeRoute(from, from, 0, scene)).toBe(true);
  expect(safeRoute(to, to, 0, scene)).toBe(true);
  expect(safeRoute(from, to, 8, scene)).toBe(true);
  textDocument(tag);
  const obstacles = measureObstacles();
  expect(obstacles).toEqual([
    { left: 180, right: 220, top: 160, bottom: 175 },
    { left: 180, right: 220, top: 180, bottom: 195 },
  ]);
  expect(safeRoute(from, from, 0, { ...scene, obstacles })).toBe(true);
  expect(safeRoute(to, to, 0, { ...scene, obstacles })).toBe(true);
  expect(safeRoute(from, to, 8, { ...scene, obstacles })).toBe(false);
});
it('handles missing main geometry without text reads', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  expect(measureRenderedText()).toEqual([]);
});

it('marks cards as blocks, apart from content', () => {
  const card = { ...box, left: 500, right: 600 };
  const root = { querySelectorAll(s: string) {
    return s.includes('data-ledge') ? [{ getBoundingClientRect: () => card }] : [{ getBoundingClientRect: () => box }];
  } };
  expect(measureObstacles(root, () => [])).toEqual([{ left: 500, right: 600, top: 160, bottom: 175, block: true }, box]);
});

// measureFloors only needs querySelectorAll and rects, so a fake page stands
// in for the document.
const el = (r: Box) => ({ getBoundingClientRect: () => ({ ...r, width: r.right - r.left, height: r.bottom - r.top }) });
const page = (cards: Box[], rules: Box[] = []) => ({
  querySelectorAll: (sel: string) => (sel.includes('"rule"') ? rules : cards).map(el),
});
const ys = (root: ReturnType<typeof page>) => [...measureFloors(root).values()].filter(fits).map((f) => f.y).sort((a, b) => a - b);

describe('measureFloors', () => {
  it('retains element IDs through scroll and classifies heading content clearance', () => {
    let scroll = 0;
    const card = { getBoundingClientRect: () => ({ left: 0, right: 200, top: 200 - scroll, bottom: 400 - scroll, width: 200, height: 200 }) };
    const heading = { ...el({ left: 0, right: 200, top: 40, bottom: 100 }), children: [el({ left: 0, right: 180, top: 40, bottom: 98 })] };
    const root = { querySelectorAll: (sel: string) => sel.includes('"rule"') ? [heading] : [card] };
    const before = measureFloors(root);
    const id = [...before].find(([, f]) => f.kind === 'card')![0];
    expect([...before.values()].find((f) => f.kind === 'heading')?.room).toBe(2);
    scroll = 20;
    expect(measureFloors(root).get(id)).toMatchObject({ y: 180, kind: 'card', base: 380 });
  });

  it('walks card tops and heading rules', () => {
    expect(ys(page([{ left: 0, right: 600, top: 300, bottom: 500 }], [{ left: 0, right: 600, top: 40, bottom: 160 }]))).toEqual([160, 300]);
  });

  it('counts a nested card that shares its parent top edge once', () => {
    const outer = { left: 0, right: 600, top: 200, bottom: 600 };
    const inner = { left: 0, right: 598, top: 202, bottom: 260 };
    expect(ys(page([outer, inner]))).toEqual([200]);
  });

  it('keeps the walls of a cramped card without offering its top as a landing', () => {
    const root = page([{ left: 0, right: 600, top: 184, bottom: 500 }], [{ left: 0, right: 600, top: 40, bottom: 160 }]);
    expect(ys(root)).toEqual([160]);
    expect([...measureFloors(root).values()]).toContainEqual(expect.objectContaining({ y: 184, base: 500, headroom: 24 }));
  });

  it('measures headroom to the nearest overlapping floor above, or none', () => {
    const root = page([
      { left: 0, right: 300, top: 194, bottom: 500 },
      { left: 400, right: 700, top: 100, bottom: 500 },
    ], [{ left: 0, right: 700, top: 40, bottom: 160 }]);
    const byY = new Map([...measureFloors(root).values()].map((f) => [f.y, f.headroom]));
    expect(byY).toEqual(new Map([[160, 60], [194, 34], [100, Infinity]]));
  });

  it('lets a spider stand at exactly its headroom and not a hair under', () => {
    const ledge = { left: 0, right: 600, y: 200, base: 400 };
    expect(fits({ ...ledge, headroom: 34 })).toBe(true);
    expect(fits({ ...ledge, headroom: 33.9 })).toBe(false);
    expect(fits(ledge)).toBe(true);
  });

  it('takes only the edges a page marks, and none of its own classes', () => {
    let selected = '';
    measureFloors({ querySelectorAll: (sel) => { if (!sel.includes('"rule"')) selected = sel; return []; } });
    expect(selected.split(', ')).toEqual(['main [data-ledge="card"]', 'main [data-ledge="top"]']);
  });

  it('does not invent side walls for a borderless table panel', () => {
    const panel = { ...el({ left: 0, right: 600, top: 200, bottom: 700 }), matches: (sel: string) => sel === '[data-ledge="top"]' };
    const root = { querySelectorAll: (sel: string) => sel.includes('"rule"') ? [] : [panel] };
    expect([...measureFloors(root).values()][0]).toMatchObject({ y: 200, base: 200 });
  });

  it('preserves clearance when the preceding card scrolls above the viewport', () => {
    const root = page([{ left: 0, right: 600, top: -200, bottom: -40 }, { left: 0, right: 600, top: 10, bottom: 300 }]);
    expect([...measureFloors(root).values()].find((f) => f.y === 10)?.room).toBe(50);
  });

  it('ignores slivers too narrow to walk', () => {
    expect(ys(page([{ left: 0, right: 80, top: 300, bottom: 400 }]))).toEqual([]);
  });
});
