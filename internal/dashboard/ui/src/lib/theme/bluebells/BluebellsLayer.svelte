<script lang="ts">
  // A bluebell wood over the page: a rim of moss along the ledges, with
  // clumps of bluebells and cushions of moss growing out of it where there
  // is room, and two or three buff-tailed bumblebees going from flower to
  // flower. A bell under a perched bee dips a little. The wood is still
  // under reduced motion as at any other time, and the bees perch still.
  // The layer takes no pointer events.
  import { onMount } from 'svelte';
  import { cueOf, debugOn } from '../cue';
  import type { Box } from '../box';
  import type { Ledge, PageMap } from '../floors';
  import { ledgeScene, placeTroupe, type About } from '../layout';
  import type { Cursor } from '../pointer';
  import { easeGazes, gazeFrom } from '../rig/gaze';
  import Rig from '../rig/Rig.svelte';
  import { measureRailAir, watchRailSky } from '../sky';
  import type { BeeView } from './bee-state';
  import { ANCHOR, beeRig, EYE, SCALE } from './bee-rig';
  import { beeAirOf, railRoom } from './beeair';
  import { beeViews, boxesOf, createBees, meadowOf, reconcileBees, restingBees, stepBees, type Bees, type Meadow } from './bees';
  import { bonksOf } from './bonks';
  import { flowersOf } from './flowers';
  import { growMoss, type Moss } from './moss';
  import MossArt from './MossArt.svelte';

  // How much of it lies about (0 to 1), which of its animals are here, and
  // what of the page is theirs.
  export let amount = 1;
  export let animals: About = 'troupe';
  export let view: (page: PageMap) => PageMap = (page) => page;

  const debug = debugOn();
  // Perched or hovering, a bee's antennae lean toward a cursor within 120px.
  const gaze = gazeFrom({ eye: EYE, anchor: ANCHOR, scale: SCALE, look: 15, reach: 120 });
  const LOOKING = new Set(['perch', 'shiver', 'hover', 'approach']);
  // A test's cue: a bonk at the first bee's next choice, or a visit to the
  // shelf, which is left empty for one.
  const CUE = cueOf(['bonk', 'shelf'] as const);

  let floors: ReadonlyMap<number, Ledge> = new Map();
  let page: PageMap = { floors, obstacles: [], width: 0, height: 0 };
  let wood: ReadonlyMap<number, Moss> = new Map();
  let meadow: Meadow | null = null;
  let group: Bees | null = null;
  let now = 0;
  let reduced = false;
  let gazes: ReadonlyMap<number, number> = new Map();
  let rail: { room: Box | null; shelf: Box | null } = { room: null, shelf: null };
  // The rail does not scroll and the page's measuring does not see it, so
  // it is watched on its own; when it may have moved, its air is looked at
  // again at the next frame, and the bees told if it did.
  let railStale = false;
  let stopRail: (() => void) | null = null;

  $: shown = group ? beeViews(group, page, now) : [];
  const NONE: ReadonlySet<string> = new Set();
  $: dipped = new Set(shown.flatMap(({ view }) => (view.on ? [view.on.flower] : [])));
  $: boxes = debug && group ? boxesOf(group, page, now) : [];

  function gazing(list: readonly { b: { id: number }; view: BeeView }[], cursor: Cursor | null, dt: number): ReadonlyMap<number, number> {
    return easeGazes(list, (v) => v.b.id, (v) => (LOOKING.has(v.view.mode) ? gaze(v.view.dir, v.view, cursor) : 0), gazes, dt);
  }

  const rectBox = (r: DOMRect): Box => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  const shelfEl = () => document.querySelector<HTMLElement>('.theme-shelf');
  // The shelf may mount after the layer, or not at all (the lab's scene),
  // so it is looked for at each frame until found.
  function watchRail() {
    const el = stopRail ? null : shelfEl();
    if (el) stopRail = watchRailSky(el, () => { railStale = true; });
  }
  // The rail's air the bees may use, and the shelf's flowers in it: none
  // with the shelf hidden or its air too shallow.
  function railNow(measured: PageMap): typeof rail {
    const el = shelfEl();
    const room = railRoom(measureRailAir(el), measured);
    const art = el?.querySelector('[data-picture="bluebells"]');
    return { room, shelf: room && art ? rectBox(art.getBoundingClientRect()) : null };
  }
  const sameRail = (a: typeof rail, b: typeof rail) => JSON.stringify(a) === JSON.stringify(b);
  const theirs = (id: number) => page.floors.has(id);
  const meadowFor = () => meadowOf(beeAirOf(page, rail.room), flowersOf(new Map([...wood].filter(([id]) => theirs(id))), rail.shelf), bonksOf(page), CUE);

  // Leaving reduced motion brings fresh bees; entering it perches these
  // ones where they are.
  const troupe = placeTroupe({ create: createBees, reconcile: reconcileBees, resting: restingBees });

  onMount(() => {
    const stopScene = ledgeScene({
      view: (measured) => view(measured),
      motion(still) { reduced = still; group = troupe.motion(group, still); },
      measured(measured, its, time) {
        page = its.view;
        floors = measured.floors;
        wood = growMoss(floors, measured.obstacles, amount);
        if (!animals) return;
        const railed = railNow(measured);
        const same = its.same && sameRail(railed, rail);
        rail = railed;
        railStale = false;
        meadow = meadowFor();
        group = troupe.place(group, meadow, same, time, reduced);
      },
      frame(time, step) {
        now = time;
        if (!animals) return;
        watchRail();
        if (railStale) {
          railStale = false;
          const railed = railNow(page);
          if (!sameRail(railed, rail)) {
            rail = railed;
            meadow = meadowFor();
            group = troupe.place(group, meadow, false, time, reduced);
          }
        }
        if (!step || !meadow || !group) return;
        group = stepBees(group, meadow, time, step.dt, Math.random, step.cursor);
        gazes = gazing(beeViews(group, page, time), step.cursor, step.dt);
      },
      stroke() {},
    });
    return () => { stopScene(); stopRail?.(); };
  });
</script>

<div class="seasonal-overlay" aria-hidden="true" data-bluebells>
  <svg width="100%" height="100%">
    {#each [...wood] as [id, m] (id)}
      {@const f = floors.get(id)}
      {#if f}
        <g transform="translate({f.left} {f.y})">
          <MossArt moss={m} {amount} dipped={reduced ? NONE : dipped} id={id} />
        </g>
      {/if}
    {/each}
    {#if debug}
      {#each boxes as b}
        <rect class="footprint" x={b.left} y={b.top} width={b.right - b.left} height={b.bottom - b.top} />
      {/each}
      {#each shown as { b, view } (b.id)}
        <text class="mode" x={view.x + 14} y={view.y - 14}>{b.id} {view.mode}</text>
      {/each}
    {/if}
  </svg>
  {#each shown as { b, view } (b.id)}
    <Rig
      pose={beeRig({ pose: view.pose, seed: b.seed, walked: view.walked, crawl: view.crawl, speed: view.speed, lean: gazes.get(b.id) ?? 0, wings: view.wings, knocked: view.knocked }, { now, still: reduced })}
      x={view.x} y={view.y} dir={view.dir} opacity={view.opacity} data-bee={view.mode} data-pose={view.pose} data-id={b.id}
    />
  {/each}
</div>

<style>
  svg { position: absolute; inset: 0; }
  .footprint { fill: none; stroke: #f4c25b; stroke-dasharray: 2 2; }
  .mode { fill: #f4c25b; font: 10px ui-monospace, monospace; }
</style>
