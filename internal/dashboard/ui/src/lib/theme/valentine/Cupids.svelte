<script lang="ts">
  // Two or three cupids hovering in the page's open air. One shoots when the
  // cursor goes still, or at something else worth a look, its arrow sticking
  // in the ledge nearest and popping into hearts; and they dodge a cursor
  // whipping past.
  import { onMount } from 'svelte';
  import { airOf, around, type Air } from '../air';
  import { debugOn } from '../cue';
  import { samePage, type Ledge, type PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { ledgeScene, placeTroupe, restOf } from '../layout';
  import { strokeSpeed } from '../pointer';
  import Rig from '../rig/Rig.svelte';
  import { between } from '../seed';
  import ArrowArt from './ArrowArt.svelte';
  import { HEART_PATH, hearts, opacity, STUCK_LENGTH, wobble } from './arrows';
  import { footprintOf } from './cupid';
  import { lookOf } from './cupid-looks';
  import { cupidRig } from './cupid-rig';
  import { arrowAt, call, createCupids, dash, reconcileCupids, restingCupids, stepCupids, views, type Cupids } from './cupids';
  import { SPOT } from './footprints';

  // What of the page is theirs.
  export let view: (page: PageMap) => PageMap = (page) => page;

  const debug = debugOn();
  let floors: ReadonlyMap<number, Ledge> = new Map();
  let page: PageMap = { floors, obstacles: [], width: 0, height: 0 };
  let air: Air | null = null;
  let group: Cupids | null = null;
  let now = 0;
  let reduced = false;
  let lastStroke = { at: -Infinity };

  $: shown = group ? views(group, page, now) : [];
  $: arrow = group?.flying ? arrowAt(page, group.flying, now) : null;

  // Leaving reduced motion brings fresh cupids; entering it keeps these
  // ones' spots.
  const troupe = placeTroupe({ create: createCupids, reconcile: reconcileCupids, resting: restingCupids });

  // Doing nothing quick.
  const RESTING: ReadonlySet<string> = new Set(['hover']);

  onMount(() => {
    // The first arrow soon enough for someone only looking in to see it.
    let opening = performance.now() + between(Math.random, 2000, 4000);
    const stop = ledgeScene({
      motion(still) { reduced = still; group = troupe.motion(group, still); },
      measured(measured, _previous, time) {
        const before = page;
        page = view(measured);
        floors = page.floors;
        air = airOf(page, SPOT);
        group = troupe.place(group, air, samePage(page, before), time, reduced);
      },
      frame(time, step) {
        now = time;
        if (!step || !air || !group) return;
        group = stepCupids(group, air, time, step.dt, Math.random, step.cursor);
        if (time >= opening) {
          opening = Infinity;
          const first = views(group, page, time)[0];
          if (first) group = call(group, air, time, first.view);
        }
        return group.flying || group.bursts.length ? 0 : restOf(group.cupids, RESTING);
      },
      stroke(segment) {
        const speed = strokeSpeed(segment, lastStroke.at);
        lastStroke = { at: segment.at };
        if (air && group) group = dash(group, air, segment.at, segment.from, segment.to, speed);
      },
    });
    const stopListening = onInterest((point) => { if (group && air && !reduced) group = call(group, air, now, point); });
    return () => { stop(); stopListening(); };
  });
</script>

<svg width="100%" height="100%">
  {#each group?.stuck ?? [] as a (a.key)}
    {@const f = floors.get(a.floor)}
    {#if f}
      <g data-arrow="stuck"><ArrowArt x={f.left + a.x} y={f.y} angle={90 + wobble(a, now)} length={STUCK_LENGTH} opacity={opacity(a, now)} /></g>
    {/if}
  {/each}
  {#each group?.bursts ?? [] as b (b.key)}
    {@const f = floors.get(b.floor)}
    {#if f}
      {#each hearts(b, now) as h, i (i)}
        <path class="heart" data-heart transform="translate({f.left + b.x + h.dx} {f.y + h.dy}) scale({h.scale})" d={HEART_PATH} fill={h.fill} opacity={h.opacity} />
      {/each}
    {/if}
  {/each}
  {#if arrow}
    <g data-arrow="flying"><ArrowArt x={arrow.x} y={arrow.y} angle={arrow.angle} length={12} head /></g>
  {/if}
  {#if debug && air}
    {#each air.spots as s}<circle class="spot" cx={s.x} cy={s.y} r="1.5" />{/each}
    {#each shown as { view } (view)}
      {@const b = around(view, footprintOf(view))}
      <rect class="footprint" x={b.left} y={b.top} width={b.right - b.left} height={b.bottom - b.top} />
    {/each}
  {/if}
</svg>
{#each shown as { c, view } (c.id)}
  <Rig
    pose={cupidRig({ pose: view.pose, seed: c.seed, beat: c.beat, progress: view.progress, aim: c.target?.aim ?? 0, speed: view.speed, accel: view.accel, gaze: c.gaze, look: lookOf(c.id) }, { now, still: reduced })}
    x={view.x} y={view.y} dir={view.dir} opacity={view.opacity} data-cupid={c.mode} data-pose={view.pose} data-id={c.id}
  />
{/each}

<style>
  svg { position: absolute; inset: 0; }
  .heart { stroke: #7a0f2e; stroke-width: .6; }
  .spot { fill: #ff8fb3; opacity: .5; }
  .footprint { fill: none; stroke: #ff8fb3; stroke-dasharray: 2 2; }
</style>
