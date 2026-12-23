import { clearance, clearRuns, type Ledge, type Obstacle, type Run } from '../../floors';
import { hash } from '../../seed';

// Places along a ledge for whatever grows or lies on it, seeded per ledge
// and in ledge-local x, each with the room there is over it: things are
// drawn as big as their spot has room for.

export type Spot = { key: string; seed: number; x: number; room: number; run: Run };
type Spacing = {
  every: number;
  // The least room worth having.
  least: number;
  inset: number;
  // Half as wide as the widest thing that may stand there.
  half: number;
  // Sets two kinds of thing on one ledge apart.
  salt: number;
};

export function spotsOn(id: number, f: Ledge, obstacles: readonly Obstacle[], { every, least, inset, half, salt }: Spacing): Spot[] {
  return clearRuns(f, obstacles, least, { inset }).flatMap((run) => {
    const lo = Math.round(run.lo);
    return Array.from({ length: Math.max(0, Math.floor((run.hi - run.lo) / every)) }, (_, i): Spot => {
      const seed = id * 61 + lo * 3 + i * 13 + salt;
      const x = run.lo + every * (i + 0.2 + 0.6 * hash(seed + 3));
      return { key: `${id}:${lo}:${i}`, seed, x, room: clearance(f, obstacles, x - half, x + half), run };
    }).filter((s) => s.room >= least);
  });
}
