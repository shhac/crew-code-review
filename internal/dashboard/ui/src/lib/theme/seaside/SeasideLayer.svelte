<script lang="ts">
  // The seaside over the page: low drifts of sand along the ledges, with a
  // shell washed up here and there, and herring gulls strutting the ledges,
  // eyeing the cursor and swooping at one left still. The layer takes no
  // pointer events.
  import { onMount } from 'svelte';
  import { samePage, type Ledge, type Obstacle, type PageMap } from '../floors';
  import { cueOf, debugOn } from '../cue';
  import { ledgeScene, placeTroupe, restOf, type About } from '../layout';
  import type { Cursor, Point } from '../pointer';
  import { easeGazes } from '../rig/gaze';
  import Rig from '../rig/Rig.svelte';
  import { reconcileBeaches, type Beach } from './drifts';
  import { middleOf, gullView, type Gull, type GullView } from './gull';
  import { gazeAt, gullRig } from './gull-rig';
  import { airspace, createGulls, CUED, PACE, reconcileGulls, restingGulls, stepGulls, type Gulls } from './gulls';
  import { routeOf } from './flight';
  import SandArt from './SandArt.svelte';
  import { swept } from './swoop';

  // How much of it lies about (0 to 1), which of its animals are here, and
  // what of the page is theirs.
  export let amount = 1;
  export let animals: About = 'troupe';
  export let view: (page: PageMap) => PageMap = (page) => page;

  let floors: ReadonlyMap<number, Ledge> = new Map();
  let scene: PageMap = { floors, obstacles: [], width: 0, height: 0 };
  let obstacles: readonly Obstacle[] = [];
  $: beaches = reconcileBeaches(floors, obstacles, amount);
  let group: Gulls | null = null;
  let now = 0;
  let reduced = false;
  // How far each gull's head is turned toward what it eyes, eased so it
  // turns smoothly rather than snapping.
  let gazes: ReadonlyMap<number, number> = new Map();
  // Poses that look about; the others keep their heads to what they do.
  const LOOKING = new Set(['stand', 'eye']);
  // A glance about after a wander: down at the ledge ahead, or a little up.
  const glance = (side: number) => (side > 0 ? 10 : -4);
  const debug = debugOn();
  // A test's cue: swoop at a cursor as soon as it stops.
  const pace = cueOf(['swoop'] as const) ? CUED : PACE;

  type Shown = { gull: Gull; view: GullView };
  $: views = (group?.gulls ?? []).flatMap((gull): Shown[] => {
    const view = gullView(gull, scene, now);
    return view ? [{ gull, view }] : [];
  });
  $: shown = views.map(({ gull, view }) => ({
    gull, view,
    pose: gullRig({ pose: view.pose, walked: view.walked, seed: gull.seed, beat: view.beat, t: view.t }, { now, still: reduced, gaze: gazes.get(gull.id) ?? 0 }),
    // Turning round, it is drawn narrowing from the old way to the new.
    squash: view.turn < 1 ? -Math.cos(Math.PI * view.turn) : 1,
  }));
  // With ?theme-debug=1: each flight's route and the boxes it was found
  // clear by.
  $: routes = debug && group ? group.gulls.flatMap((gull) => {
    const legs = gull.flight && routeOf(scene, gull.flight);
    return legs ? [{ id: gull.id, legs, boxes: swept(airspace(scene).room, legs).boxes }] : [];
  }) : [];

  // What a gull eyes: the gull in the air it watches, else the cursor.
  function eyed(s: Shown, cursor: Cursor | null): Point | null {
    const flier = s.gull.watch === null ? null : group?.gulls.find((g) => g.id === s.gull.watch);
    return flier ? middleOf(flier, scene, now) : cursor;
  }
  function gazing(list: readonly Shown[], cursor: Cursor | null, dt: number): ReadonlyMap<number, number> {
    return easeGazes(list, (s) => s.gull.id, (s) => {
      if (!LOOKING.has(s.view.pose)) return 0;
      if (s.view.glance) return glance(s.view.glance);
      return gazeAt(s.view.dir, s.view, eyed(s, cursor));
    }, gazes, dt);
  }

  // Leaving reduced motion brings fresh gulls; entering it stands these
  // ones where they are (or where a flier was landing).
  const alone = animals === 'alone';
  const troupe = placeTroupe<Gulls, PageMap>({
    create: (page, time, rand) => createGulls(page, time, rand, { alone }), reconcile: reconcileGulls,
    resting: (page, previous) => restingGulls(page, previous, { alone }),
  });

  const curve = (c: { from: Point; c1: Point; c2: Point; to: Point }) => `M${c.from.x} ${c.from.y}C${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.to.x} ${c.to.y}`;

  // Doing nothing quick.
  const RESTING: ReadonlySet<string> = new Set(['away', 'stand', 'eye']);

  onMount(() => ledgeScene({
    motion(still) { reduced = still; group = troupe.motion(group, still); },
    measured(page, _previous, time) {
      const before = scene;
      scene = view(page);
      floors = page.floors;
      obstacles = page.obstacles;
      group = animals && troupe.place(group, scene, samePage(scene, before), time, reduced);
    },
    frame(time, step) {
      now = time;
      if (!step) return;
      group = group && stepGulls(group, scene, time, step.dt, Math.random, step.cursor, pace);
      gazes = gazing(views, step.cursor, step.dt);
      return restOf(group?.gulls, RESTING);
    },
    stroke() {},
  }));
</script>

<div class="seasonal-overlay" aria-hidden="true" data-seaside>
  <svg width="100%" height="100%">
    {#each [...beaches] as [id, b] (id)}
      {@const f = floors.get(id)}
      {#if f && b.sand}
        <g transform="translate({f.left} {f.y})">
          <SandArt beach={b} />
        </g>
      {/if}
    {/each}
    {#each routes as r (r.id)}
      <g class="route" data-route={r.id}>
        {#each r.boxes as b}<rect x={b.left} y={b.top} width={b.right - b.left} height={b.bottom - b.top} />{/each}
        {#each r.legs as l}<path d={curve(l.curve)} />{/each}
      </g>
    {/each}
  </svg>
  {#each shown as { gull, view, pose, squash } (gull.id)}
    <Rig {pose} x={view.x} y={view.y} dir={view.dir} {squash} opacity={view.opacity} data-gull={gull.mode} data-pose={view.pose} data-id={gull.id} />
  {/each}
</div>

<style>
  svg { position: absolute; inset: 0; }
  .route rect { fill: rgba(80, 180, 255, .06); stroke: rgba(80, 180, 255, .5); stroke-width: .5; }
  .route path { fill: none; stroke: #ff3d7f; stroke-width: 1.2; }
</style>
