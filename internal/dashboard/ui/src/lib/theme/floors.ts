import { finite, holds, meets, type Box } from './box';
import type { Floor } from './scene';

// A page says which of its elements have edges a theme can use, and what kind,
// with data-ledge, so no theme knows any page's own markup:
// card, a box with a top to stand on and sides;
// top, only the top of one (a table's rules, say, with nothing at its sides);
// rule, the line along the bottom of a heading.
// It marks the boxes themselves, never a layout around them: that would
// bridge the gaps between them with an invisible platform.
const TOPS_ONLY = '[data-ledge="top"]';
const CARD_TOPS = `main [data-ledge="card"], main ${TOPS_ONLY}`;
const HEADING_RULES = 'main [data-ledge="rule"]';

// box.ts has the algebra; Box is still exported from here for the callers
// that have not moved to it yet.
export type { Box };
// A block is a card's own box, empty at its edges; everything else (text,
// controls, charts) is content, never to be covered, but for scenery: what a
// theme has standing on a ledge itself, which nobody walks through and
// anything may fly in front of.
export type Obstacle = Box & { block?: boolean; scenery?: boolean };
// How far a drawing reaches from its anchor: either way across (it is
// mirrored to face both ways), up and down.
export type Reach = { half: number; up: number; down: number };
// The box a pose's drawing stays inside through its whole motion, as each
// rig's test measures it: its width centred on the anchor, its height above
// it and `down` below (a walker stands on its anchor, so none; a flier's
// wings beat below the line it flies along).
type Footprint = { width: number; height: number; down?: number };
// How far an animal may reach into a card's empty edge (standing, up into
// the bottom of a card above; flying, wherever its month lets it), never
// into content.
export const CARD_REACH = 6;
export const reachOf = (f: Footprint): Reach => ({ half: f.width / 2, up: f.height, down: f.down ?? 0 });
const visibleBox = (r: Bounds) => r.width > 0 && r.height > 0 && finite(r);
// Range rectangles follow rendered text (including wrapped lines), independent
// of the element's tag. Container bounds would also block their empty space.
export function measureRenderedText(doc: Document = document): Obstacle[] {
  const main = doc.querySelector('main');
  if (!main) return [];
  const walker = doc.createTreeWalker(main, 4 /* NodeFilter.SHOW_TEXT */);
  const range = doc.createRange();
  const boxes: Obstacle[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.textContent?.trim() || !parent || parent.closest('script, style, template')) continue;
    const style = getComputedStyle(parent);
    if (style.visibility === 'hidden' || style.visibility === 'collapse' || style.display === 'none') continue;
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) {
      if (visibleBox(r)) boxes.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
  }
  return boxes;
}
// The controls a person reads before using them, by their own tags so that no
// theme knows any page's: a button's label, a box's placeholder, a choice.
const CONTROLS = ['button', 'input', 'textarea', 'select'];

// A button that draws no box of its own, neither border nor background, is
// only as big as what is in it, however far it stretches.
function controlBox(el: Element): Bounds {
  const { borderTopWidth, backgroundColor, backgroundImage } = getComputedStyle(el);
  const boxed = !el.matches('button') || parseFloat(borderTopWidth) > 0 || backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor);
  if (boxed) return el.getBoundingClientRect();
  const inside = document.createRange();
  inside.selectNodeContents(el);
  return inside.getBoundingClientRect();
}

// Every control on the page behind any dialog, which opens in front of the
// theme with controls of its own.
export function measureControls(root: ParentNode = document): Box[] {
  return Array.from(root.querySelectorAll(CONTROLS.join(', ')))
    .filter((el) => !el.closest('dialog, [role="dialog"]'))
    .map(controlBox)
    .filter(visibleBox)
    .map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
}

// Text and charts block birds even when they do not provide a ledge.
export function measureObstacles(root: Page = document, text: () => readonly Obstacle[] = measureRenderedText): Obstacle[] {
  const boxes = [...text()];
  // A DOMRect's sides are getters, so a block is copied field by field.
  root.querySelectorAll(CARD_TOPS).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (visibleBox(r)) boxes.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, block: true });
  });
  // Controls can paint values without DOM text nodes; retain their full bounds.
  root.querySelectorAll(['svg', 'canvas', ...CONTROLS].map((tag) => `main ${tag}`).join(', ')).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (visibleBox(r)) boxes.push(r);
  });
  return boxes;
}

const MIN_WIDTH = 120;
// A nested card that starts where its parent does is the same edge twice.
const SAME_EDGE = 8;
// A floor also knows how much clear space sits on it, up to whatever is
// above: enough for a spider to pass under is not enough to stand a candle.
// headroom is narrower: the gap up to the nearest floor overlapping it from
// above, which is what runs through a creature standing there. Each creature
// decides for itself how much it needs.
// round is the radius of a card's corners, where it has any: whatever lies
// right up to its ends follows them (corners.ts).
export type Ledge = Floor & { room: number; headroom: number; kind?: 'card' | 'heading'; round?: number };

// What measuring needs from the page: the document, or a fake one in tests.
type Bounds = Box & { width: number; height: number };
type Measurable = { getBoundingClientRect(): Bounds; children?: ArrayLike<Measurable>; matches?(selector: string): boolean };
type Page = { querySelectorAll(selectors: string): { forEach(visit: (el: Measurable) => void): void } };

const ids = new WeakMap<Measurable, number>();
let nextId = 1;

function idOf(el: Measurable): number {
  const known = ids.get(el);
  if (known !== undefined) return known;
  ids.set(el, nextId);
  return nextId++;
}

const spans = (a: { left: number; right: number }, b: { left: number; right: number }) => a.left < b.right && b.left < a.right;
const overlaps = (a: Floor, b: Floor) => Math.abs(a.y - b.y) < SAME_EDGE && spans(a, b);
const headroom = (f: Floor, all: Floor[]) => Math.min(Infinity, ...all.filter((g) => g.y < f.y && spans(f, g)).map((g) => f.y - g.y));

// The clear space on a heading rule is what its own content leaves free.
function roomInside(el: Measurable, r: Bounds): number {
  const kids = Array.from(el.children ?? [], (k) => k.getBoundingClientRect().bottom);
  return kids.length === 0 ? r.height : r.bottom - Math.max(...kids);
}

// The clear space on a card top runs up to the nearest thing above it.
function roomAbove(f: Floor, blocks: Bounds[]): number {
  const above = blocks.filter((b) => b.bottom <= f.y + 1 && spans(f, b)).map((b) => b.bottom);
  // Above-screen cards still leave real clearance over the visible card.
  return above.length ? f.y - Math.max(...above) : Infinity;
}

// The radius a box's corners are drawn with, the larger of the top two.
function roundOf(el: Measurable, r: Bounds): number {
  if (typeof Element === 'undefined' || !(el instanceof Element)) return 0;
  const { borderTopLeftRadius, borderTopRightRadius } = getComputedStyle(el);
  const px = (v: string) => (v.endsWith('%') ? (parseFloat(v) / 100) * r.width : parseFloat(v)) || 0;
  return Math.min(r.width / 2, r.height / 2, Math.max(px(borderTopLeftRadius), px(borderTopRightRadius)));
}

// Every floor on the page right now, keyed by an id stable for the life of
// its element, in viewport coordinates.
export function measureFloors(root: Page = document): Map<number, Ledge> {
  const floors = new Map<number, Floor>();
  const rooms = new Map<number, number>();
  const kinds = new Map<number, Ledge['kind']>();
  const rounds = new Map<number, number>();
  const blocks: Bounds[] = [];
  const add = (el: Measurable, edge: 'top' | 'bottom') => {
    const r = el.getBoundingClientRect();
    if (r.width < MIN_WIDTH || r.height === 0) return;
    blocks.push(r);
    const floor = { left: r.left, right: r.right, y: r[edge], base: el.matches?.(TOPS_ONLY) ? r[edge] : r.bottom };
    if ([...floors.values()].some((f) => overlaps(f, floor))) return;
    floors.set(idOf(el), floor);
    kinds.set(idOf(el), edge === 'top' ? 'card' : 'heading');
    const round = edge === 'top' ? roundOf(el, r) : 0;
    if (round) rounds.set(idOf(el), round);
    if (edge === 'bottom') rooms.set(idOf(el), roomInside(el, r));
  };
  // Document order lists a parent before its children, so the outer card
  // claims a shared edge and the inner one is skipped.
  root.querySelectorAll(CARD_TOPS).forEach((el) => add(el, 'top'));
  root.querySelectorAll(HEADING_RULES).forEach((el) => add(el, 'bottom'));
  const all = [...floors.values()];
  return new Map(
    [...floors]
      // A ledge with no headroom stays: its walls and its own decorations do
      // not depend on what can stand on it.
      .map(([id, f]) => [id, { ...f, ...(rounds.has(id) && { round: rounds.get(id) }), kind: kinds.get(id), headroom: headroom(f, all), room: rooms.get(id) ?? roomAbove(f, blocks) }]),
  );
}

// How tall something can stand on f over the stretch x0..x1 (ledge-local):
// up to the next ledge above, and lower wherever text, a control, a chart or
// a card overhangs that stretch. With reach, it may also rise that far past
// the bottom edge of a card or a ledge above, into their empty edges, but
// never into content.
export function clearance(f: Ledge, obstacles: readonly Obstacle[], x0: number, x1: number, reach = 0): number {
  const over = obstacles.filter((o) => o.top < f.y - 1 && o.right > f.left + x0 && o.left < f.left + x1);
  return Math.min(f.headroom + reach, ...over.map((o) => f.y - o.bottom + (o.block ? reach : 0)));
}

// A stretch of a ledge, in ledge-local x.
export type Run = { lo: number; hi: number };

// The stretches of f where something height tall fits, sampled every step px
// and kept inset px in from each end (reach as for clearance).
export function clearRuns(f: Ledge, obstacles: readonly Obstacle[], height: number, { inset = 8, step = 4, reach = 0 } = {}): Run[] {
  if (f.headroom + reach < height) return [];
  // Only what overhangs low enough can block; the rest is skipped per sample.
  const low = obstacles.filter((o) => f.y - o.bottom < height);
  return runsAlong(f.right - f.left, inset, step, (x) => clearance(f, low, x - step / 2, x + step / 2, reach) >= height);
}

// The stretches of a length where open says a sample is, sampled every step
// px and kept inset px in from each end, merged into runs.
export function runsAlong(length: number, inset: number, step: number, open: (at: number) => boolean): Run[] {
  const count = Math.max(0, Math.floor((length - 2 * inset) / step) + 1);
  const xs = Array.from({ length: count }, (_, i) => inset + i * step).filter(open);
  return xs.reduce<Run[]>((runs, x) => {
    const last = runs.at(-1);
    return last && last.hi === x - step ? [...runs.slice(0, -1), { lo: last.lo, hi: x }] : [...runs, { lo: x, hi: x }];
  }, []);
}

// One measurement of everything a scene is placed against, taken together so
// its ledges and obstacles always describe the same layout. main is the box
// of `main` (absent where there is none, or nothing measured it).
export type PageMap = { floors: ReadonlyMap<number, Ledge>; obstacles: readonly Obstacle[]; width: number; height: number; main?: Box };

const boxOf = (el: Element | null): Box | undefined => {
  const r = el?.getBoundingClientRect();
  return r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
};

export function measurePage(): PageMap {
  return { floors: measureFloors(), obstacles: measureObstacles(), width: innerWidth, height: innerHeight, main: boxOf(document.querySelector('main')) };
}

// Where a creature may newly settle or head for: clear of the top bar and the
// window's bottom edge, and wholly inside the window's width.
export const TOP_MARGIN = 70;
export const BOTTOM_MARGIN = 30;
export const inView = (f: Ledge, scene: PageMap) => f.y >= TOP_MARGIN && f.y <= scene.height - BOTTOM_MARGIN && f.left >= 0 && f.right <= scene.width;

export const samePage = (a: PageMap, b: PageMap) => a.width === b.width && a.height === b.height
  && JSON.stringify(a.main) === JSON.stringify(b.main)
  && JSON.stringify([...a.floors]) === JSON.stringify([...b.floors]) && JSON.stringify(a.obstacles) === JSON.stringify(b.obstacles);

// A card's side, in viewport px, with the side its open air is on (-1: to its
// left). id is the ledge's id with l or r, so a wall lives as long as its
// card's element does. A point on a wall is held as d, px down from its top,
// so it rides with its card on scroll as ledge-local x does.
type Wall = { id: string; floor: number; side: -1 | 1; x: number; top: number; bottom: number };

// A card shorter than this has no side worth the name.
const MIN_WALL = 24;
// A side whose outer strip this wide lies wholly inside another card faces
// into that card (it is nested in it), so it is no wall.
const STRIP = 4;
// Between a wall and its card's content: kept clear of content too, so
// whatever touches the side is never touching text.
const SKIN = 2;

// The box beside w, from its x outward (or inward, for a negative width).
const besideWall = (w: Wall, width: number, top: number, bottom: number): Box => {
  const far = w.x + w.side * width;
  return { left: Math.min(w.x, far), right: Math.max(w.x, far), top, bottom };
};

// Every card's two sides, from the page map alone, so they describe the same
// layout as its ledges and obstacles (which must have been measured: they are
// how a nested card's inner side is told apart). Headings and the
// leaderboard's panel have no sides, as their ledges have no base.
export function walls(page: PageMap): Wall[] {
  const cards = page.obstacles.filter((o) => o.block);
  return [...page.floors].flatMap(([floor, f]) => {
    if (f.kind !== 'card' || f.base - f.y < MIN_WALL) return [];
    const sides: Wall[] = [
      { id: `${floor}:l`, floor, side: -1, x: f.left, top: f.y, bottom: f.base },
      { id: `${floor}:r`, floor, side: 1, x: f.right, top: f.y, bottom: f.base },
    ];
    return sides.filter((w) => !cards.some((c) => holds(c, besideWall(w, STRIP, w.top, w.bottom))));
  });
}

// The stretches of w, in wall-local d, where a box depth px deep stands clear
// in front of it: off every obstacle (another card included), inside main
// and the window, with nothing but the card's empty edge just inside the
// side. Sampled every step px, kept inset px from the wall's ends.
export function wallRuns(w: Wall, page: PageMap, depth: number, { inset = 8, step = 4 } = {}): Run[] {
  const { main } = page;
  if (!main) return [];
  const view = { left: 0, right: page.width, top: 0, bottom: page.height };
  const content = page.obstacles.filter((o) => !o.block);
  const open = (d: number) => {
    const top = w.top + d - step / 2;
    const bottom = top + step;
    const front = besideWall(w, depth, top, bottom);
    return holds(main, front) && holds(view, front) && !page.obstacles.some((o) => meets(front, o))
      && !content.some((o) => meets(besideWall(w, -SKIN, top, bottom), o));
  };
  return runsAlong(w.bottom - w.top, inset, step, open);
}
