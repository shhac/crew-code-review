import type { Ledge, Run } from '../floors';
import type { Point } from '../pointer';
import { ROUND, type Plot } from './plot';

// What stands on the shelf's ledge and where: a tree, and something people
// have left beside it. A short column has less of both, never one over the
// other or off the ledge's end.

// The tree is this tall where there is room, and gone rather than smaller.
const TALLEST = 150;
const LEAST = 76;
// Sky kept over it.
const OVER = 24;
// What is beside the tree keeps this far from the ledge's end, and from the
// trunk.
const MARGIN = 3;
const CLEAR = 12;
// Nothing grows this near the trunk.
const ROOTS = 8;
// Below this height there is nothing beside the tree either.
export const LOW = 60;

// Where across the column the trunk is, and the middle of what is beside it.
type Spots = { at: number; kit: number };
type Art = { width: number; height: number; trunk: number };

export type Standing = {
  // height is down to the horizon.
  width: number; height: number;
  edge: Ledge;
  // How tall the tree is, or would be were there room for one at all.
  tall: number; treeless: boolean;
  trunk: number;
  // What is beside the tree: its middle, and its size against its art's own.
  kitAt: number; kitScale: number;
  // The stretches of the ledge they stand on, along it.
  taken: readonly Run[];
};

export function standingOn(plot: Plot | null, spots: Spots, kitWide: number): Standing {
  const width = plot ? plot.right - plot.left : 0;
  const height = plot?.ground ?? 0;
  const card = plot?.card ?? null;
  const edge: Ledge = { left: card?.left ?? 0, right: card?.right ?? width, y: height, base: height + 80, room: Infinity, headroom: Infinity, kind: 'card', round: card ? ROUND : 0 };
  const tall = Math.min(TALLEST, height - OVER);
  const trunk = width * spots.at;
  const end = edge.right - MARGIN;
  const kitScale = Math.min(1, Math.max(0.75, tall / 130), (end - trunk - CLEAR) / (kitWide || 1));
  const half = (kitWide * kitScale) / 2;
  const kitAt = Math.min(width * spots.kit, end - half);
  const along = (lo: number, hi: number): Run => ({ lo: lo - edge.left, hi: hi - edge.left });
  return {
    width, height, edge, tall, treeless: tall < LEAST, trunk, kitAt, kitScale,
    taken: [along(trunk - ROOTS, trunk + ROOTS), ...(kitWide ? [along(kitAt - half, kitAt + half)] : [])],
  };
}

// A point of the tree's picture, given as fractions of it, where it is drawn.
// fullTall is the height the art is drawn at that `tall` is a share of.
export const inTree = (s: Standing, art: Art, fullTall: number, at: Point): Point => {
  const scale = s.tall / fullTall;
  return { x: s.trunk + (at.x - art.trunk) * art.width * scale, y: s.height + 3 - (1 - at.y) * art.height * scale };
};
