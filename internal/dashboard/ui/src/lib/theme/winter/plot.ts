import { union, type Box } from '../box';

// The sidebar's piece of winter, worked out from whatever is round it: the
// night fills the column from where the shelf starts down to its foot, and
// what is under the shelf stands on a card of its own, whose top is one more
// ledge. Nothing here knows what those things are, and none of them is moved.

export type Plot = Box & {
  // The horizon, down from the plot's top.
  ground: number;
  // The card behind what is under the shelf, in the plot's own coordinates.
  card: Box | null;
};

// The card's margin round what is on it, and how near the column's sides and
// foot it may come.
const PAD = { x: 10, y: 14 };
const CLEAR = 4;
// How far the night's faded top edge reaches over the shelf.
const REACH = 10;
export const ROUND = 12;

// All in the shelf's own coordinates.
export function plotOf(shelf: Box, column: Box, below: readonly Box[]): Plot {
  const local = (b: Box): Box => ({ left: b.left - shelf.left, right: b.right - shelf.left, top: b.top - shelf.top, bottom: b.bottom - shelf.top });
  const { left, right, bottom } = local(column);
  const top = -REACH;
  const shown = below.filter((b) => b.right > b.left && b.bottom > b.top);
  if (!shown.length) return { left, right, top, bottom, ground: shelf.bottom - shelf.top - top, card: null };
  const held = local(shown.reduce(union));
  const card = {
    left: Math.max(CLEAR, held.left - PAD.x - left), right: Math.min(right - left - CLEAR, held.right + PAD.x - left),
    top: held.top - PAD.y - top, bottom: Math.min(bottom - top - CLEAR, held.bottom + PAD.y - top),
  };
  return { left, right, top, bottom, ground: card.top, card };
}

const boxOf = (el: Element): Box => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom }; };
const after = (el: Element | null): Element[] => (el ? [el, ...after(el.nextElementSibling)] : []);

// Measures the plot now and whenever anything round the shelf changes size,
// comes or goes. There is none while the shelf is not shown.
export function watchPlot(shelf: HTMLElement, onChange: (plot: Plot | null) => void): () => void {
  const column = shelf.parentElement;
  if (!column) return () => {};
  const measure = () => {
    if (!shelf.getClientRects().length) { onChange(null); return; }
    const { left, top } = column.getBoundingClientRect();
    const inner = { left: left + column.clientLeft, right: left + column.clientLeft + column.clientWidth, top: top + column.clientTop, bottom: top + column.clientTop + column.clientHeight };
    onChange(plotOf(boxOf(shelf), inner, after(shelf.nextElementSibling).map(boxOf)));
  };
  const sized = new ResizeObserver(measure);
  const watch = () => { sized.disconnect(); [column, shelf, ...after(shelf.nextElementSibling)].forEach((el) => sized.observe(el)); };
  const changed = new MutationObserver(watch);
  changed.observe(column, { childList: true });
  watch();
  return () => { sized.disconnect(); changed.disconnect(); };
}
