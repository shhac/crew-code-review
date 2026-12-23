import { meets, type Box } from '../box';
import { steepTo } from '../corners';
import { walls, type Ledge, type PageMap } from '../floors';
import type { Point } from '../pointer';
import { hash } from '../seed';
import { DRIFT, type Kind } from './art';

// The one landmark an installation has: a bank of moss over the corner of a
// card, on its open side, with somebody's burrow in it, or a pine, or a stick
// with a scarf on it that is a snowman every winter, when snow drifts over
// the whole of it. Which, and on which side, come from the installation's
// seed.

// The page's corner it lies on, the side its open air is on, and how big it
// is drawn (1 as DRIFT gives it).
export type Landmark = Point & { kind: Kind; floor: number; side: -1 | 1; scale: number };

// How far a drift at full size stands off the side, and reaches along the
// top, up from it and down it.
const OUT = DRIFT.width * DRIFT.corner.x;
const ALONG = DRIFT.width - OUT;
const UP = DRIFT.height * DRIFT.corner.y;
const DOWN = DRIFT.height - UP;
const SCALES = [1, 0.85, 0.7];
const AIR = 3;
// How far onto the card it laps, at its corner's full size.
const LAP = 7;

// A burrow with somebody at home is the most to play with, so it is the
// commonest.
export function kindOf(home: number): Kind {
  const roll = hash(home + 3);
  if (roll < 0.5) return 'burrow';
  return roll < 0.75 ? 'pine' : 'snowman';
}

const across = (x: number, side: -1 | 1, from: number, to: number) => {
  const a = x + side * from, b = x + side * to;
  return { left: Math.min(a, b), right: Math.max(a, b) };
};

// The room it takes, beside the card, over its top and along its edge.
const beside = (m: Pick<Landmark, 'x' | 'y' | 'side'>, k: number): Box => ({ ...across(m.x, m.side, 1, OUT * k + AIR), top: m.y - UP * k, bottom: m.y + DOWN * k });
export const over = (m: Pick<Landmark, 'x' | 'y' | 'side'>, k: number): Box => ({ ...across(m.x, m.side, -ALONG * k, OUT * k), top: m.y - UP * k, bottom: m.y - 1 });
const onCard = (m: Pick<Landmark, 'x' | 'y' | 'side'>, k: number): Box[] => [
  { ...across(m.x, m.side, -LAP * k, 0), top: m.y, bottom: m.y + DOWN * k },
  { ...across(m.x, m.side, -ALONG * k, 0), top: m.y, bottom: m.y + LAP * k },
];

// On the topmost card with a corner to spare, on the side this one favours
// where either would do. Whether it is in sight makes no odds, so scrolling
// never moves it to another.
export function placeLandmark(page: PageMap, home: number): Landmark | null {
  const { main } = page;
  if (!main) return null;
  const favoured = hash(home + 5) < 0.6 ? -1 : 1;
  const content = page.obstacles.filter((o) => !o.block);
  const corners = walls(page).sort((a, b) => Math.round(a.top - b.top) || Number(b.side === favoured) - Number(a.side === favoured));
  for (const w of corners) {
    const corner = { x: w.x, y: w.top, side: w.side };
    const scale = SCALES.find((k) => {
      const out = beside(corner, k);
      return w.bottom - w.top >= DOWN * k + 8 && out.left >= Math.max(0, main.left) && out.right <= Math.min(page.width, main.right)
        && !page.obstacles.some((o) => meets(out, o)) && !content.some((o) => [over(corner, k), ...onCard(corner, k)].some((box) => meets(box, o)));
    });
    if (scale) return { ...corner, kind: kindOf(home), floor: w.floor, scale };
  }
  return null;
}

// The ground's snow is banked up against a drift, deep where it comes off the
// card's corner and less as it goes, so the two are one lie of snow. drift is
// how much of it there is; x is ledge-local.
const BANK = 13;
export function bankedBy(mark: Landmark, ledge: Pick<Ledge, 'left' | 'right' | 'round'>, drift: number): (x: number) => number {
  const k = mark.scale * drift;
  return (x) => {
    const from = mark.side < 0 ? x : ledge.right - ledge.left - x;
    return from < steepTo(ledge) ? 0 : BANK * k * Math.max(0, 1 - from / (ALONG * k * 1.25)) ** 0.7;
  };
}

// Where a point of the picture is on the page.
export function inPicture(mark: Landmark, at: Point): Point {
  const k = mark.scale;
  return { x: mark.x + mark.side * (DRIFT.corner.x - at.x) * DRIFT.width * k, y: mark.y + (at.y - DRIFT.corner.y) * DRIFT.height * k };
}
