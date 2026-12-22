// Winter's pictures and what the scene lines up with in them, as fractions of
// each picture, printed by design-docs/winter/export.py. Regenerated art
// means running it and copying these again. Sizes are in page pixels.
import kitChocolates from '../valentine/valentine-kit.webp';
import kitCocoa from '../aurora/winter-kit.webp';
import presents from '../christmas/presents.webp';
import crocus0 from './crocus-0.webp';
import crocus1 from './crocus-1.webp';
import crocus2 from './crocus-2.webp';
import daffodils from './daffodils-bud.webp';
import driftBurrow from './drift-burrow.webp';
import driftPine from './drift-pine.webp';
import driftSnowman from './drift-snowman.webp';
import foxPeek from './fox-peek.webp';
import presentGold from './present-gold.webp';
import presentGreen from './present-green.webp';
import presentsOpen from './presents-open.webp';
import saplingBuds from './sapling-buds.webp';
import saplingCatkins from './sapling-catkins.webp';
import saplingFrost from './sapling-frost.webp';
import snowdrop0 from './snowdrop-0.webp';
import snowdrop1 from './snowdrop-1.webp';
import snowdrop2 from './snowdrop-2.webp';
import snowdrop3 from './snowdrop-3.webp';
import snowdropBuds from './snowdrop-buds.webp';
import snowdropShoots from './snowdrop-shoots.webp';
import snowdropsPot from './snowdrops-pot.webp';
import christmasTree from './tree.webp';
import type { Kit, Tree } from './calendar';

export type Picture = { src: string; width: number; height: number };

export const SHOOTS: Picture = { src: snowdropShoots, width: 16, height: 8.7 };
export const BUDS: Picture = { src: snowdropBuds, width: 16, height: 15 };
export const SNOWDROPS: readonly Picture[] = [
  { src: snowdrop0, width: 16, height: 14.3 }, { src: snowdrop1, width: 16, height: 15.3 },
  { src: snowdrop2, width: 16, height: 15.7 }, { src: snowdrop3, width: 16, height: 14.3 },
];
// The last is still in bud.
export const CROCUSES: readonly Picture[] = [
  { src: crocus0, width: 16, height: 14.3 }, { src: crocus1, width: 16, height: 14.3 }, { src: crocus2, width: 15.7, height: 16 },
];

// The rail's tree, all to one height, so the three birches (one tree, drawn
// from the same place) swap without moving. trunk is where it stands.
export const TREES: Record<Tree, Picture & { trunk: number }> = {
  christmas: { src: christmasTree, width: 132, height: 168, trunk: 0.5 },
  frosted: { src: saplingFrost, width: 127, height: 168, trunk: 0.475 },
  budding: { src: saplingBuds, width: 127, height: 168, trunk: 0.475 },
  catkins: { src: saplingCatkins, width: 127, height: 168, trunk: 0.475 },
};
export const BULBS: readonly (readonly [x: number, y: number])[] = [
  [0.658, 0.352], [0.485, 0.39], [0.32, 0.397], [0.405, 0.555], [0.591, 0.564],
  [0.275, 0.671], [0.717, 0.673], [0.482, 0.708], [0.598, 0.82], [0.392, 0.822],
];

export const KITS: Record<Exclude<Kit, 'none'>, readonly Picture[]> = {
  green: [{ src: presentGreen, width: 98, height: 52 }],
  greenAndGold: [{ src: presentGreen, width: 98, height: 52 }, { src: presentGold, width: 98, height: 52 }],
  presents: [{ src: presents, width: 98, height: 52 }],
  opened: [{ src: presentsOpen, width: 112, height: 46 }],
  cocoa: [{ src: kitCocoa, width: 108, height: 54 }],
  snowdrops: [{ src: snowdropsPot, width: 56, height: 59 }],
  chocolates: [{ src: kitChocolates, width: 90, height: 63 }],
  daffodils: [{ src: daffodils, width: 54, height: 86 }],
};

// A drift lies over a card's corner. corner is where that corner is in the
// picture, burrow the middle of its mouth and radius its size; out is how
// far the drift stands off the card's side at the size given here.
export const DRIFTS = { burrow: driftBurrow, pine: driftPine, snowman: driftSnowman };
export const DRIFT = { width: 128.3, height: 107.3, corner: { x: 0.3582, y: 0.21 }, burrow: { x: 0.1988, y: 0.3815 }, radius: 12.2 };
// The fox's faces, one square cell each: ahead, blinking, looking right and
// left as we see it, and an ear cocked.
export const FACES = { src: foxPeek, cell: 26, ahead: 0, blink: 1, right: 2, left: 3, cocked: 4 };
