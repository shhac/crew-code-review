import { holds, meets, type Box } from './box';

// The page as the themes see it: the ledges to stand on, what is over them
// that nothing may cover, and the sums on both. measure.ts reads it all off
// the page; nothing here touches it.

// base is where the element ends below its ledge.
export type Floor = { left: number; right: number; y: number; base: number };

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
export type Footprint = { width: number; height: number; down?: number };
// How far an animal may reach into a card's empty edge (standing, up into
// the bottom of a card above; flying, wherever its month lets it), never
// into content.
export const CARD_REACH = 6;
export const reachOf = (f: Footprint): Reach => ({ half: f.width / 2, up: f.height, down: f.down ?? 0 });
// A floor also knows how much clear space sits on it, up to whatever is
// above: enough for a spider to pass under is not enough to stand a candle.
// headroom is narrower: the gap up to the nearest floor overlapping it from
// above, which is what runs through a creature standing there. Each creature
// decides for itself how much it needs.
// round is the radius of a card's corners, where it has any: whatever lies
// right up to its ends follows them (corners.ts).
export type Ledge = Floor & { room: number; headroom: number; kind?: 'card' | 'heading'; round?: number };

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
