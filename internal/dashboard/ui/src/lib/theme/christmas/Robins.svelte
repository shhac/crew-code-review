<script lang="ts">
  // Robins on the page's ledges: hopping, pecking and flying between them,
  // and coming over to see a cursor that has stopped, or anything else worth
  // a look.
  import { onMount } from 'svelte';
  import { samePage, type PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { measureShared, watchPage } from '../layout';
  import { sceneLoop } from '../lifecycle';
  import { observePointer, pointerTracker, type Cursor, type Point } from '../pointer';
  import { between } from '../seed';
  import { feet, sameFeet } from '../year/feet';
  import { advanceFlock, answerFlock, createFlock, reconcileFlock } from './flock';
  import RobinArt from './RobinArt.svelte';
  import { createRobinPlayback } from './robin-playback';
  import { birdPose, type Bird, type Scene } from './robin';
  import { ROBIN } from './perch';

  // Injected by the synthetic lab; the dashboard uses real elapsed time.
  export let clock: () => number = () => performance.now();
  export let random: () => number = Math.random;
  // What of the page is theirs.
  export let view: (page: PageMap) => PageMap = (page) => page;
  // Whether the second is on the move soon after they are first seen.
  export let lively = true;

  // A cursor still this long is worth coming to see, this often at most.
  const STILL = 1100;
  const VISITS = 6000;
  // The second is its mate: a little smaller, and paler in the breast.
  const SIZES = [1, 0.9];
  const players = [createRobinPlayback(), createRobinPlayback(1800)];

  let scene: Scene = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  let birds: readonly Bird[] = createFlock(scene, 0, random);
  let now = 0;
  let reduced = false;
  $: drawings = birds.map((bird, index) => ({ bird, drawing: birdPose(bird, scene, now), articulation: players[index].pose(bird, now, reduced) }));

  function plant(standing: readonly Bird[]) {
    const next = new Map<number, number[]>();
    standing.forEach((bird) => {
      if (bird.perch && !bird.action) next.set(bird.perch.floor, [...(next.get(bird.perch.floor) ?? []), bird.perch.x]);
    });
    if (!sameFeet($feet, next)) $feet = next;
  }

  // The second's first flight. Placing the birds afresh starts their rests
  // again, and the page's data arrives just after they do, so it is kept
  // until it is flown.
  let outing = Infinity;
  const OUTING = 1;
  const goingOut = (flock: readonly Bird[], time: number) =>
    flock.map((bird, i) => (i === OUTING && outing < Infinity ? { ...bird, restUntil: Math.max(outing, time), flightAt: outing } : bird));

  onMount(() => {
    const pointer = pointerTracker();
    let dirty = true, measuredAt = -Infinity, fresh = true, restarting = true;
    let page: PageMap = scene;
    let cursor: Cursor | null = null, visited = { at: -Infinity, to: NaN };
    const forget = () => { pointer.reset(); cursor = null; };
    const reset = () => { forget(); players.forEach((player) => player.reset()); dirty = true; restarting = true; };
    const measure = (time: number, frame: number) => {
      const previousScene = scene;
      page = measureShared(frame);
      scene = view(page);
      const sameGeometry = samePage(scene, previousScene);
      // Until the page's data is in there is only the heading to share.
      const filling = time < outing && outing < Infinity && scene.floors.size > previousScene.floors.size;
      if (fresh || filling) {
        outing = lively ? time + between(random, 1500, 4500) : Infinity;
        players.forEach((player) => player.reset());
        birds = goingOut(createFlock(scene, time, random), time);
      }
      else if (restarting || !sameGeometry) {
        const checked = reconcileFlock(birds, scene, time, random);
        birds = birds.map((bird, index) => {
          const before = bird.perch && previousScene.floors.get(bird.perch.floor);
          const after = bird.perch && scene.floors.get(bird.perch.floor);
          // Live updates below a safe perch preserve each bird's idle cycle.
          const idleUnmoved = !bird.action && !bird.alert && checked[index].perch === bird.perch
            && before && after && before.left === after.left && before.y === after.y;
          if (!restarting && idleUnmoved) return bird;
          players[index].reset();
          return checked[index];
        });
        birds = goingOut(birds, time);
      }
      fresh = false; restarting = false; dirty = false; measuredAt = performance.now();
    };
    const visit = (point: Point) => {
      const came = answerFlock(birds, scene, now, random, point);
      if (came === birds) return;
      birds = came;
      visited = { ...visited, at: now };
    };
    const loop = sceneLoop((frame, still) => {
      now = clock();
      if (still !== reduced) { reduced = still; reset(); }
      if (dirty) measure(now, frame);
      birds = still ? birds.map((bird) => ({ ...bird, action: null, alert: false })) : advanceFlock(birds, scene, now, random);
      if (!still && cursor && now - cursor.at >= STILL && now - visited.at >= VISITS && visited.to !== cursor.at) {
        visited = { ...visited, to: cursor.at };
        visit(cursor);
      }
      if (now >= outing && birds[OUTING].action) outing = Infinity;
      plant(birds);
    }, reset);
    const changed = () => { pointer.reset(); dirty = true; loop.invalidate(); };
    const stopWatching = watchPage(changed, () => ({ scene: page, at: measuredAt }));
    const stopPointer = observePointer((e) => {
      if (reduced || document.hidden) { forget(); return; }
      const at = clock();
      const stroke = pointer.move(e, at);
      if (dirty || !stroke) return;
      cursor = { ...stroke.to, at };
      birds = advanceFlock(birds, scene, stroke.at, random, stroke);
    }, forget);
    const stopListening = onInterest((point) => { if (!reduced && !dirty) visit(point); });
    return () => { players.forEach((player) => player.reset()); loop.stop(); stopPointer(); stopWatching(); stopListening(); $feet = new Map(); };
  });
</script>

{#each drawings as { bird, drawing, articulation }, index (index)}
  {#if drawing}
    <div class="robin" class:mate={index === 1} data-robin={index} data-floor={bird.perch?.floor} data-action={bird.action?.kind ?? 'idle'} data-pose={drawing.pose} data-facing={drawing.dir} data-rotation={drawing.rotation}
      style="left: {drawing.x - ROBIN.anchorX}px; top: {drawing.y - ROBIN.anchorY}px; width: {ROBIN.width}px; height: {ROBIN.height}px; transform: rotate({drawing.rotation}deg) scale({drawing.dir * SIZES[index]}, {SIZES[index]}); transform-origin: {ROBIN.anchorX}px {ROBIN.anchorY}px">
      <RobinArt pose={drawing.pose} {articulation} {reduced} />
    </div>
  {/if}
{/each}

<style>
  .robin { position: absolute; max-width: none; }
  .mate { filter: saturate(.78) brightness(1.08) hue-rotate(9deg); }
</style>
