import type { PageMap } from '../floors';
import { inTurn, placeIds, regroup, troupeSize } from '../group';
import { pageOf } from '../ledges';
import { apart } from '../math';
import type { Cursor, Point } from '../pointer';
import { between, type Rand } from '../seed';
import { createFox, fresh, reconcileFox, restingFox, satUp, stepFox, type Fox } from './fox';

// The foxes on the page together: how many to keep, and the rules that keep
// them apart, on top of each one's night in fox.ts.

// One startled awake rouses those asleep within this far on the page enough
// to look up.
const LOOK_REACH = 220;

// How many to keep (two, or three where the page had room for three when
// they were placed), and each one.
export type Foxes = { target: number; foxes: Fox[] };

// The last of them is awake when it is first seen, sat looking about, and
// soon off, so a short visit sees one up and about.
const EARLY = { min: 2600, max: 4400 };

// alone: just the one, come as a guest among other animals.
export function createFoxes(scene: PageMap, now: number, rand: Rand, { alone = false } = {}): Foxes {
  const placed = placeIds<Fox>(alone ? [0] : [0, 1, 2], (others, id) => createFox(scene, now, rand, others, fresh(id)));
  const target = alone ? 1 : troupeSize(placed);
  const foxes = placed.slice(0, target);
  return { target, foxes: foxes.map((fox, i) => (i === foxes.length - 1 ? satUp(fox, now, now + between(rand, EARLY.min, EARLY.max)) : fox)) };
}

// Each kept where it can be (group.ts's regroup), one that must move placed
// clear of every other fox; then any missing placed afresh.
export function reconcileFoxes(group: Foxes, scene: PageMap, now: number, rand: Rand): Foxes {
  const foxes = regroup(group.foxes, group.target, (fox, settled, all) => reconcileFox(fox, scene, now, rand, settled, all), (others, id) => createFox(scene, now, rand, others, fresh(id)));
  return { ...group, foxes };
}

// Reduced motion: all asleep, each kept where it lay where it still can be.
export function restingFoxes(scene: PageMap, previous: Foxes | null, party = {}): Foxes {
  const group = previous ?? { target: createFoxes(scene, 0, () => 0.5, party).target, foxes: [] };
  const foxes = regroup(group.foxes, group.target, (fox, settled, all) => restingFox(scene, fox, settled, fox, all), (others, id) => restingFox(scene, null, others, fresh(id)));
  return { ...group, foxes };
}

// One step for all of them, each in turn seeing the others as they now are.
// One startled awake makes the others asleep within LOOK_REACH look up.
export function stepFoxes(group: Foxes, scene: PageMap, now: number, dt: number, rand: Rand, cursor: Cursor | null): Foxes {
  const step = (fox: Fox, others: Fox[]) => stepFox(fox, scene, now, dt, rand, cursor, others);
  const lookUp = (before: Fox, after: Fox, other: Fox) => {
    const roused = before.mode === 'asleep' && after.mode === 'waking' && after.startled;
    const at = roused ? pageOf(scene, after) : null;
    const there = at && other.mode === 'asleep' ? pageOf(scene, other) : null;
    return at && there && apart(at, there) <= LOOK_REACH ? { ...other, look: now + between(rand, 1200, 2000) } : other;
  };
  return { ...group, foxes: inTurn(group.foxes, step, lookUp) };
}

// Something worth a look: those asleep or sat within sight of it raise their
// heads.
const HEEDFUL: readonly Fox['mode'][] = ['asleep', 'sit'];
const SIGHT = 700;
const HEED = 2500;
export function heed(group: Foxes, scene: PageMap, now: number, point: Point): Foxes {
  return { ...group, foxes: group.foxes.map((fox) => {
    const at = HEEDFUL.includes(fox.mode) ? pageOf(scene, fox) : null;
    return at && apart(at, point) <= SIGHT ? { ...fox, look: now + HEED, dir: point.x >= at.x ? 1 : -1 } : fox;
  }) };
}
