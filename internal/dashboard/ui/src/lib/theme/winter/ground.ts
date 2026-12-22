import { reconcileRime, type Rime } from '../aurora/frost';
import { snowProfile, type Fall } from '../christmas/snow';
import { depth, reconcileSnow, wipeSnow, type Snow } from '../christmas/wipe';
import { clearance, inView, type Ledge, type Obstacle, type PageMap } from '../floors';
import { brush, reconcileMeadows, type Meadow } from '../hares/grass';
import type { Point, Segment } from '../pointer';
import { between, hash, pick, type Rand } from '../seed';
import { scatterPetals, type Petal } from '../valentine/petals';
import type { Winter } from './calendar';
import { brushFlowers, reconcileFlowers, type Flower } from './flowers';
import { iciclesOn, type Icicle } from './icicles';

// Everything that lies, grows or hangs on the page's ledges, laid out from
// one measurement and one day. All of it is in ledge-local x, so a scroll,
// which moves every ledge alike, leaves it be: signatureOf says when it
// needs laying out again.

export type Ground = {
  snow: ReadonlyMap<number, Snow[]>;
  rime: ReadonlyMap<number, Rime>;
  flowers: ReadonlyMap<number, Flower[]>;
  grass: ReadonlyMap<number, Meadow>;
  petals: ReadonlyMap<number, Petal[]>;
};
export const BARE: Ground = { snow: new Map(), rime: new Map(), flowers: new Map(), grass: new Map(), petals: new Map() };

// Nothing on the ground stands taller than this, so nothing higher over a
// ledge matters to it.
const TALLEST = 30;
// Kept between the snow and whatever hangs over it.
const GAP = 4;

const overhanging = (f: Ledge, obstacles: readonly Obstacle[]) =>
  obstacles.filter((o) => o.top < f.y - 1 && f.y - o.bottom < TALLEST && o.right > f.left && o.left < f.right);

// What the ground's layout comes from, as text: each ledge's length and
// room, and what hangs low over it, measured from the ledge.
export function signatureOf(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[]): string {
  return [...floors].map(([id, f]) => {
    const over = overhanging(f, obstacles).map((o) => [o.left - f.left, o.right - f.left, f.y - o.bottom].map(Math.round).join(','));
    return [id, Math.round(f.right - f.left), Math.round(Math.min(f.room, TALLEST)), Math.round(Math.min(f.headroom, TALLEST)), f.kind, Math.round(f.round ?? 0), ...over].join(' ');
  }).join('|');
}

// How deep snow may lie at each x of a ledge, or no limit but its own.
function clearOver(f: Ledge, obstacles: readonly Obstacle[]): Fall['clear'] {
  const over = overhanging(f, obstacles);
  return over.length ? (x) => clearance(f, over, x - 1, x + 1) - GAP : undefined;
}

const sparse = <T>(of: ReadonlyMap<number, T[]>, keep: (item: T) => boolean): Map<number, T[]> => new Map([...of].map(([id, items]) => [id, items.filter(keep)]));

// banked: the ledges with snow piled against something on them, and how deep.
export type Banked = ReadonlyMap<number, (x: number) => number>;
export function layGround(floors: ReadonlyMap<number, Ledge>, obstacles: readonly Obstacle[], winter: Winter, old: Ground, banked: Banked = new Map()): Ground {
  const { snow, frost, grass, petals } = winter;
  return {
    snow: snow > 0 ? reconcileSnow(floors, old.snow, (id, f) => snowProfile(id, f, { amount: snow, clear: clearOver(f, obstacles), bank: banked.get(id) })) : BARE.snow,
    rime: frost > 0 ? reconcileRime(floors, obstacles, old.rime) : BARE.rime,
    flowers: reconcileFlowers(floors, obstacles, winter, old.flowers),
    grass: grass > 0 ? sparse(reconcileMeadows(floors, obstacles, old.grass), (p) => p.phase < grass) : BARE.grass,
    petals: petals > 0 ? sparse(scatterPetals(floors, obstacles), (p) => hash(p.x * 1.7 + p.size) < petals) : BARE.petals,
  };
}

// Icicles hang from the other edge, over whatever is further down the page.
const FALLS = 270;
export function hangIcicles(floors: ReadonlyMap<number, Ledge>, page: PageMap, amount: number): Icicle[] {
  if (amount <= 0) return [];
  return [...floors].flatMap(([id, f]) => {
    const under = page.obstacles.filter((o) => o.bottom > f.base + 1 && o.top < f.base + FALLS && o.right > f.left && o.left < f.right);
    return iciclesOn(id, id, f, { ...page, obstacles: under }, amount);
  });
}

// --- Disturbed ---------------------------------------------------------------

// What a stroke of the cursor does to all of it: snow off, flowers nodding,
// grass parting.
export const brushGround = (ground: Ground, floors: ReadonlyMap<number, Ledge>, stroke: Segment): Ground => ({
  ...ground,
  snow: ground.snow.size ? wipeSnow(ground.snow, floors, stroke) : ground.snow,
  flowers: brushFlowers(ground.flowers, floors, stroke),
  grass: ground.grass.size ? brush(ground.grass, floors, stroke) : ground.grass,
});

const PUFF_REACH = 14;
const WORTH = 2;

// Where on a ledge a stroke kicks snow up, if it passes any.
export function kicked(snow: Ground['snow'], floors: ReadonlyMap<number, Ledge>, stroke: Segment): { floor: number; at: Point } | null {
  for (const [id, samples] of snow) {
    const f = floors.get(id);
    if (!f || Math.abs(stroke.to.y - f.y + 4) > PUFF_REACH || stroke.to.x < f.left || stroke.to.x > f.right) continue;
    const x = stroke.to.x - f.left;
    const under = samples.find((s) => Math.abs(s.x - x) <= 1.5);
    if (under && depth(under, stroke.at) > WORTH) return { floor: id, at: { x: stroke.to.x, y: f.y - depth(under, stroke.at) } };
  }
  return null;
}

// The room for something thrown up from a ledge about page x.
export const roomAt = (f: Ledge, page: PageMap, x: number): number => clearance(f, page.obstacles, x - f.left - 30, x - f.left + 30);

// A deep place in the snow, in sight, about to give way by itself.
export function slumpAt(snow: Ground['snow'], floors: ReadonlyMap<number, Ledge>, page: PageMap, rand: Rand): { floor: number; at: Point } | null {
  const deep = [...snow].flatMap(([id, samples]) => {
    const f = floors.get(id);
    if (!f || !inView(f, page)) return [];
    const best = samples.filter((s) => s.wiped === s.seed && s.seed > 5 && !s.least);
    return best.length ? [{ id, f, best }] : [];
  });
  if (!deep.length) return null;
  const { id, f, best } = pick(rand, deep);
  const s = best[Math.floor(between(rand, 0, best.length - 1))];
  return { floor: id, at: { x: f.left + s.x, y: f.y - s.seed } };
}
