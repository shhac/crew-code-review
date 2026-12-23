// The year's pictures and what the scene lines up with in them, as fractions
// of each picture, printed by design-docs/year/export.py. Regenerated art
// means running it and copying these again. Sizes are in page pixels.
import kitCocoa from '../aurora/winter-kit.webp';
import kitBluebells from '../bluebells/bluebell-shelf.webp';
import woodpile from '../bonfire/woodpile.webp';
import presents from '../christmas/presents.webp';
import basket from '../easter/basket.webp';
import daffodils from '../hares/daffodils.webp';
import kitSeaside from '../seaside/seaside-kit.webp';
import kitChocolates from '../valentine/valentine-kit.webp';
import kitStrawberries from '../wimbledon/summer-kit.webp';
import type { Bank, Kit, Tree } from './calendar';

export type Picture = { src: string; width: number; height: number };

// Each stays a file of its own however small it is: a day shows a few of
// them, and should not cost the page the whole year's.
const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, import: 'default', query: '?no-inline' });
function file(name: string): string {
  const src = FILES[`./pictures/${name}.webp`];
  if (!src) throw new Error(`there is no ${name}.webp`);
  return src;
}
const picture = (name: string, width: number, height: number): Picture => ({ src: file(name), width, height });

export const SHOOTS = picture('snowdrop-shoots', 24, 13);
export const BUDS = picture('snowdrop-buds', 24, 22.3);
export const BLOOMS = {
  snowdrops: [picture('snowdrop-0', 24, 21.7), picture('snowdrop-1', 24, 23.3), picture('snowdrop-2', 24, 23.3), picture('snowdrop-3', 24, 21.7)],
  // The third is still in bud.
  crocuses: [
    picture('crocus-0', 24, 21.7), picture('crocus-1', 24, 21.7), picture('crocus-2', 23.3, 24),
    picture('crocus-3', 24, 16.3), picture('crocus-4', 18.7, 24), picture('crocus-5', 24, 15),
  ],
  daffodils: [picture('daffodil-0', 22.3, 30), picture('daffodil-1', 30, 21), picture('daffodil-2', 30, 27.7)],
  primroses: [picture('primrose-0', 18, 14), picture('primrose-1', 18, 10.3), picture('primrose-2', 18, 16.3)],
  daisies: [picture('daisy-0', 16.3, 18), picture('daisy-1', 18, 16.7), picture('daisy-2', 18, 16.7)],
  blackberries: [picture('blackberry-0', 24, 15.3), picture('blackberry-1', 24, 21.3), picture('blackberry-2', 24, 15.7)],
  toadstools: [picture('toadstool-0', 20, 19.7), picture('toadstool-1', 20, 16.7), picture('toadstool-2', 20, 16)],
};
export const LEAVES = [picture('leaf-0', 10, 11), picture('leaf-1', 11, 11), picture('leaf-2', 11, 10), picture('leaf-3', 10, 11), picture('leaf-4', 4.7, 11), picture('leaf-5', 11, 6.3)];
export const ROSE_PETALS = [
  picture('rose-petal-0', 9, 9), picture('rose-petal-1', 9, 7.3), picture('rose-petal-2', 8, 9),
  picture('rose-petal-3', 9, 6), picture('rose-petal-4', 5, 9), picture('rose-petal-5', 9, 6.3),
];
export const FERNS = [picture('fern-0', 26, 17.7), picture('fern-1', 14.3, 26), picture('fern-2', 26, 23), picture('fern-3', 26, 24), picture('fern-4', 26, 18), picture('fern-5', 26, 19.3)];

// The rail's tree, all to one height. trunk is where it stands in its
// picture, at where that is across the rail, and kit where whatever is
// beside it is. The birch is one tree, drawn over and over from the same
// place, so it swaps without moving.
type Standing = Picture & { trunk: number; at: number; kit: number };
const birch = (season: string): Standing => ({ ...picture(`birch-${season}`, 112.3, 168), trunk: 0.271, at: 0.16, kit: 0.64 });
export const TREES: Record<Tree, Standing> = {
  christmas: { ...picture('tree', 132, 168), trunk: 0.5, at: 0.33, kit: 0.72 },
  snowy: birch('snow'), bare: birch('bare'), buds: birch('buds'), catkins: birch('catkins'),
  spring: birch('spring'), summer: birch('summer'), autumn: birch('autumn'), late: birch('late'),
};
export const BULBS: readonly (readonly [x: number, y: number])[] = [
  [0.658, 0.352], [0.485, 0.39], [0.32, 0.397], [0.405, 0.555], [0.591, 0.564],
  [0.275, 0.671], [0.717, 0.673], [0.482, 0.708], [0.598, 0.82], [0.392, 0.822],
];

// What stands beside the tree. Those that move have a component of their own
// (kits.ts) instead of a picture.
export type LiveKit = 'cake' | 'scarecrow' | 'pumpkins' | 'bonfire';
export const KITS: Record<Exclude<Kit, 'none' | LiveKit>, readonly Picture[]> = {
  green: [picture('present-green', 98, 52)],
  greenAndGold: [picture('present-green', 98, 52), picture('present-gold', 98, 52)],
  presents: [{ src: presents, width: 98, height: 52 }],
  opened: [picture('presents-open', 112, 46)],
  cocoa: [{ src: kitCocoa, width: 108, height: 54 }],
  snowdrops: [picture('snowdrops-pot', 56, 59)],
  chocolates: [{ src: kitChocolates, width: 90, height: 63 }],
  daffodilBuds: [picture('daffodils-bud', 54, 86)],
  daffodils: [{ src: daffodils, width: 57, height: 88 }],
  basket: [{ src: basket, width: 132, height: 60 }],
  bluebells: [{ src: kitBluebells, width: 116, height: 72 }],
  strawberries: [{ src: kitStrawberries, width: 134, height: 53 }],
  seaside: [{ src: kitSeaside, width: 114, height: 64 }],
  woodpile: [{ src: woodpile, width: 118, height: 33.5 }],
};

// A bank of moss lies over a card's corner, and in winter a drift on that,
// drawn from the same place. corner is where that corner is in the picture,
// burrow the middle of its mouth and radius its size.
export type Kind = 'burrow' | 'pine' | 'snowman';
export const bankOf = (kind: Kind, season: Bank): string => file(`bank-${kind}-${season}`);
export const DRIFT = { width: 125, height: 110.3, corner: { x: 0.3587, y: 0.2495 }, burrow: { x: 0.1995, y: 0.4122 }, radius: 12.2 };
// A drift that has all its snow, and what is drawn of it at each stage of a
// thaw: how much of it is left at the first of those, and between them.
const THAW = { first: 0.12, apart: 0.15, stages: 6 };
export function driftOf(kind: Kind, amount: number): string | null {
  const stage = Math.round((amount - THAW.first) / THAW.apart);
  if (amount <= 0 || stage < 0) return null;
  return file(stage < THAW.stages ? `drift-${kind}-${stage}` : `drift-${kind}`);
}
// Whoever is at home, one square cell to a face: ahead, blinking, looking
// right and left as we see it, and startled.
export const FACES = { cell: 26, ahead: 0, blink: 1, right: 2, left: 3, cocked: 4 };
export const FOX = file('fox-peek');
export const MOUSE = file('mouse-peek');
