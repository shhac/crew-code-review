import { finite, spans, type Box } from './box';
import type { Floor, Ledge, Obstacle, PageMap } from './floors';

// Everything the themes read off the page, as floors.ts has it.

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

const boxOf = (el: Element | null): Box | undefined => {
  const r = el?.getBoundingClientRect();
  return r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
};

export function measurePage(): PageMap {
  return { floors: measureFloors(), obstacles: measureObstacles(), width: innerWidth, height: innerHeight, main: boxOf(document.querySelector('main')) };
}
