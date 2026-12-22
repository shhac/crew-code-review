<script lang="ts">
  // The sidebar's own corner of winter: a night sky down the column, and a
  // card behind whatever is under the shelf, whose top edge is one more snowy
  // ledge, with a tree standing on it and whatever the days have brought.
  // Flick at the tree and it shakes. Where all that goes is in plot.ts.
  import { onMount } from 'svelte';
  import type { Ledge } from '../floors';
  import { sceneLoop } from '../lifecycle';
  import { apart } from '../math';
  import { distance, observePointer, pointerTracker, type Point, type Segment } from '../pointer';
  import { between } from '../seed';
  import { season } from '../theme';
  import { BULBS, KITS, TREES } from './art';
  import { winterOn } from './calendar';
  import Flecks from './Flecks.svelte';
  import { nodding } from './flowers';
  import { BARE, brushGround, kicked, layGround, type Ground } from './ground';
  import LedgeArt from './LedgeArt.svelte';
  import { homeOf } from './place';
  import { ROUND, watchPlot, type Plot } from './plot';
  import { addFlecks, allSpent, burst, type Fleck } from './puffs';
  import RailSky from './RailSky.svelte';

  const TALLEST = 150;
  const LEAST = 76;
  // Sky kept over the tree.
  const OVER = 24;
  const SLOW = 66;
  const SHAKE = 700;
  const BRIGHT = 44;

  let root: HTMLElement;
  let scene: HTMLElement | null = null;
  let plot: Plot | null = null;
  let treeArt: HTMLElement | null = null;
  let kitArt: HTMLElement | null = null;
  let ground: Ground = BARE;
  let cursor: Point | null = null;
  let flecks: Fleck[] = [];
  let slow = 0;
  let quick = 0;
  let reduced = false;

  // height is down to the horizon.
  $: width = plot ? plot.right - plot.left : 0;
  $: height = plot?.ground ?? 0;
  $: card = plot?.card ?? null;
  $: winter = winterOn($season.day);
  $: home = homeOf($season.seed);
  // Its own ledge, by an id no ledge of the page has.
  $: id = home + 7;
  $: edge = { left: card?.left ?? 0, right: card?.right ?? width, y: height, base: height + 80, room: Infinity, headroom: Infinity, kind: 'card', round: card ? ROUND : 0 } satisfies Ledge;
  $: ledges = new Map<number, Ledge>(width ? [[id, edge]] : []);
  $: ground = layGround(ledges, [], winter, ground);

  // In a short window the tree shrinks first, and then goes.
  $: tall = Math.min(TALLEST, height - OVER);
  $: tree = tall >= LEAST ? TREES[winter.tree] : null;
  $: scale = tall / TREES.christmas.height;
  $: trunk = width * 0.33;
  $: kit = winter.kit === 'none' || height < 60 ? [] : KITS[winter.kit];
  $: kitScale = Math.min(1, Math.max(0.75, tall / 130));
  $: bulbs = tree && winter.tree === 'christmas' ? BULBS.map(([x, y], i) => ({ x: trunk + (x - tree.trunk) * tree.width * scale, y: height + 3 - (1 - y) * tree.height * scale, beat: 2.7 + (i % 4) * 0.45, delay: -0.7 * i })) : [];
  const near = (b: Point, at: Point | null) => !!at && apart(b, at) < BRIGHT;

  const shake = (el: HTMLElement | null, turn: number) => el?.animate(
    [0, 1, -0.7, 0.45, -0.2, 0].map((k) => ({ transform: `rotate(${k * turn}deg)` })), { duration: SHAKE, easing: 'ease-out' });

  onMount(() => {
    const pointer = pointerTracker();
    // Where it is across the page, which only a change of layout alters.
    let beside: DOMRect | null = null;
    let shaken = { tree: -Infinity, kit: -Infinity }, puffed = -Infinity;
    const throwUp = (at: Point, room: number, count: number, now: number) => { flecks = addFlecks(flecks, burst(at, room, count, now, Math.random), now); };

    const wayOf = (stroke: Segment) => (stroke.to.x >= stroke.from.x ? 1 : -1);
    function shakeTree(stroke: Segment) {
      const middle = { x: trunk, y: height - tall * 0.45 };
      if (!tree || stroke.at - shaken.tree <= SHAKE || distance(middle, stroke.from, stroke.to) >= tall * 0.3) return;
      shaken = { ...shaken, tree: stroke.at };
      shake(treeArt, 2.2 * wayOf(stroke));
      // Snow comes off the branches, while there is any on them.
      if (winter.tree !== 'christmas' && winter.tree !== 'frosted') return;
      for (const dx of [-0.2, 0, 0.2]) throwUp({ x: trunk + dx * tall, y: middle.y + between(Math.random, -18, 18) }, 6, 4, stroke.at);
    }
    function nudgeKit(stroke: Segment) {
      if (!kit.length || stroke.at - shaken.kit <= SHAKE || distance({ x: width * 0.72, y: height - 24 }, stroke.from, stroke.to) >= 30) return;
      shaken = { ...shaken, kit: stroke.at };
      shake(kitArt, 3 * wayOf(stroke));
    }
    function brushFloor(stroke: Segment) {
      if (Math.abs(stroke.to.y - height) > 40) return;
      const kick = stroke.at - puffed > 70 ? kicked(ground.snow, ledges, stroke) : null;
      if (kick) { puffed = stroke.at; throwUp(kick.at, 20, 4, stroke.at); }
      ground = brushGround(ground, ledges, stroke);
    }

    const forget = () => { pointer.reset(); if (cursor) cursor = null; };
    const loop = sceneLoop((now, still) => {
      if (still !== reduced) { reduced = still; flecks = []; ground = layGround(ledges, [], winter, BARE); }
      if (still) return;
      const tick = Math.floor(now / SLOW) * SLOW;
      if (slow !== tick) slow = tick;
      if (flecks.length || (ground.flowers.get(id) ?? []).some((p) => nodding(p, now))) quick = now;
      if (flecks.length && allSpent(flecks, now)) flecks = [];
    }, forget);
    const stopPointer = observePointer((e) => {
      if (reduced || !scene) { forget(); return; }
      const stroke = pointer.move(e, performance.now());
      // Most strokes are nowhere near it. One may well cross all of it
      // between two events.
      beside ??= scene.getBoundingClientRect();
      if (!stroke || Math.max(stroke.from.x, stroke.to.x) < beside.left || Math.min(stroke.from.x, stroke.to.x) > beside.right) { if (cursor) cursor = null; return; }
      const box = scene.getBoundingClientRect();
      const local = (p: Point) => ({ x: p.x - box.left, y: p.y - box.top });
      cursor = local(stroke.to);
      const across = { from: local(stroke.from), to: cursor, at: stroke.at };
      shakeTree(across);
      nudgeKit(across);
      brushFloor(across);
    }, forget);
    const stopWatching = watchPlot(root, (now) => { plot = now; beside = null; });
    // Whatever moves it out from under the cursor ends the stroke.
    addEventListener('resize', forget);
    addEventListener('scroll', forget, { capture: true, passive: true });
    return () => { loop.stop(); stopPointer(); stopWatching(); removeEventListener('resize', forget); removeEventListener('scroll', forget, true); };
  });
</script>

<div class="theme-shelf winter-shelf" aria-hidden="true" data-tree={winter.tree} data-kit={winter.kit} bind:this={root}>
  {#if plot && width && height > 20}
    <div class="scene" bind:this={scene} style="left: {plot.left}px; top: {plot.top}px; width: {width}px; height: {plot.bottom - plot.top}px">
      <div class="sky"><RailSky {winter} {home} sky={{ width, height }} treetop={tree ? height - tall : height} {cursor} /></div>
      {#if card}<div class="card" style="left: {card.left}px; top: {card.top}px; width: {card.right - card.left}px; height: {card.bottom - card.top}px; border-radius: {ROUND}px"></div>{/if}
      <div class="standing" style="height: {height}px">
        <!-- Cut off at the ground they stand in. -->
        <div class="rooted">
          {#if tree}
            <div class="tree" bind:this={treeArt} style="left: {trunk - tree.trunk * tree.width * scale}px; width: {tree.width * scale}px; height: {tree.height * scale}px; transform-origin: {tree.trunk * 100}% 100%">
              <img src={tree.src} alt="" />
            </div>
          {/if}
          <div class="kit" bind:this={kitArt}>
            {#each kit as k}<img src={k.src} alt="" style="width: {k.width * kitScale}px; height: {k.height * kitScale}px; margin-left: {(-k.width * kitScale) / 2}px" />{/each}
          </div>
        </div>
        {#each bulbs as b}
          <span class="fairy-light" class:bright={near(b, cursor)} style="left: {b.x}px; top: {b.y}px; --beat: {b.beat}s; --delay: {b.delay}s"></span>
        {/each}
        <svg {width} {height}>
          <g transform="translate({edge.left} {height})">
            <LedgeArt {id} ledge={edge} {ground} {winter} feet={[]} {slow} {quick} {reduced} />
          </g>
          <Flecks {flecks} now={quick} />
        </svg>
      </div>
    </div>
  {/if}
</div>

<style>
  .winter-shelf { position: relative; flex: 1; pointer-events: none; user-select: none; }
  /* Behind what is in the column, which is never moved or restyled for it. */
  .scene { position: absolute; z-index: -1; }
  .standing { position: absolute; left: 0; right: 0; top: 0; }
  .rooted { position: absolute; inset: 0; overflow: hidden; }
  .card { position: absolute; box-sizing: border-box; border: 1px solid #33444c; background: #1d2a30; }
  .sky { position: absolute; inset: 0; overflow: hidden; mask-image: linear-gradient(transparent, #000 28px); }
  .tree { position: absolute; bottom: -3px; }
  .tree img { display: block; width: 100%; height: 100%; }
  .kit { position: absolute; left: 72%; bottom: -1px; transform-origin: 50% 100%; }
  .kit img { position: absolute; bottom: 0; left: 0; max-width: none; }
  svg { position: absolute; left: 0; top: 0; overflow: visible; }
  .fairy-light {
    position: absolute; width: 11px; height: 11px; border-radius: 50%; transform: translate(-50%, -50%);
    background: radial-gradient(circle, #fff0bf 0%, rgba(255, 202, 100, .8) 20%, rgba(255, 180, 60, 0) 70%);
    animation: twinkle var(--beat) ease-in-out var(--delay) infinite alternate;
  }
  .fairy-light.bright { width: 17px; height: 17px; animation: none; opacity: 1; }
  @keyframes twinkle { from { opacity: .35; } to { opacity: .8; } }
  @media (prefers-reduced-motion: reduce) {
    .fairy-light { animation: none; opacity: .6; }
  }
</style>
