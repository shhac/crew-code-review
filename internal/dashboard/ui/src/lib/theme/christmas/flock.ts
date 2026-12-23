import type { Point, Segment } from '../pointer';
import { advanceBird, answer, createBird, position, reconcileBird, STANDING, type Bird, type Scene } from './robin';
import { curveBounds } from './flight-route';

function reservedScene(scene: Scene, others: readonly Bird[]): Scene {
  const obstacles = [...scene.obstacles];
  for (const bird of others) {
    for (const perch of [bird.perch, bird.action?.target]) {
      if (!perch || !scene.floors.has(perch.floor)) continue;
      const p = position(perch, scene);
      obstacles.push({ left: p.x - STANDING.half, right: p.x + STANDING.half, top: p.y - STANDING.tall, bottom: p.y + 1 });
    }
    if (bird.action) {
      if (bird.action.route) obstacles.push(...bird.action.route.map(curveBounds));
      else {
        const a = bird.action;
        obstacles.push({ left: Math.min(a.from.x, a.to.x) - STANDING.half, right: Math.max(a.from.x, a.to.x) + STANDING.half,
          top: Math.min(a.from.y, a.to.y) - a.rise - STANDING.tall, bottom: Math.max(a.from.y, a.to.y) });
      }
    }
  }
  return { ...scene, obstacles };
}

export function createFlock(scene: Scene, now: number, random: () => number): Bird[] {
  const first = createBird(scene, now, random);
  // Prefer another ledge initially, with another clear pocket as a fallback.
  const floors = new Map([...scene.floors].sort(([a], [b]) => Number(a === first.perch?.floor) - Number(b === first.perch?.floor)));
  const second = createBird(reservedScene({ ...scene, floors }, [first]), now, random);
  return [first, { ...second, restUntil: second.restUntil + 1800, flightAt: second.flightAt + 3000 }];
}

export function reconcileFlock(birds: readonly Bird[], scene: Scene, now: number, random: () => number): Bird[] {
  const settled: Bird[] = [];
  for (const bird of birds) settled.push(reconcileBird(bird, reservedScene(scene, settled), now, random));
  return settled;
}

// The birds once the page has been laid out again, and which were put down
// afresh. A change below a bird that is only standing leaves it as it was,
// partway through whatever it was at, unless all are to start again.
export function resettleFlock(birds: readonly Bird[], before: Scene, after: Scene, now: number, random: () => number, all: boolean): { birds: Bird[]; afresh: number[] } {
  const checked = reconcileFlock(birds, after, now, random);
  const undisturbed = (bird: Bird, i: number) => {
    if (all || !bird.perch || bird.action || bird.alert || checked[i].perch !== bird.perch) return false;
    const was = before.floors.get(bird.perch.floor), is = after.floors.get(bird.perch.floor);
    return !!was && !!is && was.left === is.left && was.y === is.y;
  };
  const kept = birds.map(undisturbed);
  return { birds: birds.map((bird, i) => (kept[i] ? bird : checked[i])), afresh: kept.flatMap((k, i) => (k ? [] : [i])) };
}

export function advanceFlock(birds: readonly Bird[], scene: Scene, now: number, random: () => number, cursor: Segment | null = null): Bird[] {
  const next = [...birds];
  for (let i = 0; i < next.length; i++) {
    const others = next.filter((_, index) => index !== i);
    const available = reservedScene(scene, others);
    if (!next[i].perch) next[i] = reconcileBird(next[i], available, now, random);
    next[i] = advanceBird(next[i], available, now, random, cursor, !others.some(bird => bird.action?.kind === 'flight'));
  }
  return next;
}

// Whichever bird can comes to see something, unless one is already flying.
export function answerFlock(birds: readonly Bird[], scene: Scene, now: number, random: () => number, point: Point): readonly Bird[] {
  if (birds.some((bird) => bird.action?.kind === 'flight')) return birds;
  for (const [i, bird] of birds.entries()) {
    const came = answer(bird, reservedScene(scene, birds.filter((_, j) => j !== i)), now, random, point);
    if (came) return birds.map((other, j) => (j === i ? came : other));
  }
  return birds;
}
