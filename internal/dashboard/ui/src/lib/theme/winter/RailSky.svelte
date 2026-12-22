<script lang="ts">
  // The rail's sky: stars and a moon, snow falling before Christmas, the
  // northern lights in January, dawn and a rose sky as February comes, and
  // fireworks at the New Year. sky is the part over the horizon; the night's
  // own colours carry on under it, behind whatever is there.
  import { onMount } from 'svelte';
  import { curtains, STILL, type Curtain } from '../aurora/aurora';
  import { LIFE, nextBurst, rocket, sparks, stillBurst, type Burst, type Spark } from '../bonfire/fireworks';
  import { sceneLoop } from '../lifecycle';
  import { apart } from '../math';
  import type { Point } from '../pointer';
  import type { SkySize } from '../sky';
  import { moonAt, type Winter } from './calendar';
  import { constellationOf, flakesOf, MOON, moonPath, moonPlace, starsOf } from './rail-sky';

  export let winter: Winter;
  export let home: number;
  export let sky: SkySize;
  // Where the tree's top is, down from the sky's own.
  export let treetop: number;
  // The cursor, in the sky's own coordinates.
  export let cursor: Point | null;

  // The lights drift over many seconds, so they are drawn this often.
  const LIGHTS_EVERY = 80;
  const LIGHTS_DEEP = 230;
  const LOOK = 58;

  let shown: Curtain[] = [];
  let bursting: Spark[] = [];
  let trail: ReturnType<typeof rocket> = null;
  let colour = '#f4c25b';

  $: lit = { width: sky.width, height: Math.min(LIGHTS_DEEP, sky.height) };
  $: hasLights = winter.aurora > 0.02 && lit.height >= 90;
  $: hasFireworks = winter.fireworks && sky.height >= 110;
  $: stars = starsOf(home, sky, winter.stars);
  $: pattern = constellationOf(home, sky, treetop);
  $: moon = moonPlace(home, sky);
  $: phase = moonAt(winter.day);
  $: flakes = flakesOf(home, sky, winter.snowfall);
  $: found = !!cursor && !!pattern && pattern.stars.some((s) => cursor && apart(s, cursor) < LOOK);

  onMount(() => {
    let burst: Burst | null = null, drawn = -Infinity;
    const lights = (now: number) => { shown = curtains(lit, now); };
    const loop = sceneLoop((now, reduced) => {
      if (hasLights && (reduced || now - drawn >= LIGHTS_EVERY)) { drawn = now; lights(reduced ? STILL : now); }
      if (!hasFireworks) { burst = null; if (bursting.length) bursting = []; if (trail) trail = null; return; }
      if (reduced) { bursting = stillBurst(sky); trail = null; return; }
      // The first soon enough to be seen by someone only looking in.
      burst ??= { ...nextBurst(now, sky, Math.random), at: now + 2200 };
      if (now > burst.at + LIFE) burst = nextBurst(now - 3000, sky, Math.random);
      const next = sparks(burst, now);
      if (next.length || bursting.length) bursting = next;
      colour = burst.colour;
      const climb = rocket(burst, sky, now);
      if (climb || trail) trail = climb;
    }, () => { burst = null; });
    redraw = () => { drawn = -Infinity; loop.invalidate(); };
    return loop.stop;
  });
  // A still scene draws again only when told the sky or the day has changed.
  let redraw = () => {};
  $: if (winter && sky) redraw();
</script>

<div class="night" style="--horizon: {sky.height}px; --dawn: {winter.dawn * 0.34}; --rose: {winter.rose * 0.3}"></div>
{#each stars as s}
  <i class="star" style="left: {s.x}px; top: {s.y}px; scale: {s.r / 2}; --beat: {s.beat}s; --delay: {s.delay}s"></i>
{/each}
<svg width={sky.width} height={sky.height}>
  {#if hasLights}
    <defs>
      {#each shown as c, i}
        <linearGradient id="winter-curtain-{i}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={c.colour} stop-opacity="0" /><stop offset=".55" stop-color={c.colour} stop-opacity=".5" /><stop offset=".8" stop-color={c.colour} stop-opacity=".9" /><stop offset="1" stop-color={c.colour} stop-opacity="0" />
        </linearGradient>
      {/each}
    </defs>
    <g data-aurora opacity={winter.aurora} shape-rendering="crispEdges">
      {#each shown as c, i}
        <g fill="url(#winter-curtain-{i})" opacity={c.opacity}>
          {#each c.folds as f}<rect x={f.x} y={f.y.toFixed(1)} width={f.width} height={f.height.toFixed(1)} opacity={f.opacity.toFixed(2)} />{/each}
        </g>
      {/each}
    </g>
  {/if}
  {#if pattern}
    <g class="pattern" class:found data-constellation>
      {#each pattern.lines as [a, b]}<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />{/each}
      {#each pattern.stars as s}<circle cx={s.x} cy={s.y} r="1.5" />{/each}
    </g>
  {/if}
  {#if moon}
    <g data-moon transform="translate({moon.x} {moon.y}) rotate(-18)">
      <circle r={MOON} fill="#3b4d59" opacity=".7" />
      <path d={moonPath(phase.lit, phase.waxing)} fill="#f3ead0" />
    </g>
  {/if}
  {#if trail}
    <line x1={trail.x} y1={trail.y1} x2={trail.x} y2={trail.y2} stroke="#ffd9a0" stroke-width="1.2" stroke-linecap="round" opacity={trail.opacity} />
  {/if}
  {#each bursting as s}
    <line data-spark x1={s.tx} y1={s.ty} x2={s.x} y2={s.y} stroke={colour} stroke-width={s.r * 2} stroke-linecap="round" opacity={s.opacity} />
  {/each}
</svg>
{#each flakes as f}
  <i class="flake" style="left: {f.x}px; width: {f.size}px; height: {f.size}px; --fall: {f.fall}s; --delay: {f.delay}s; --drift: {f.drift}px; --down: {sky.height}px"></i>
{/each}

<style>
  .night {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 52% calc(var(--horizon) * .42) at 50% var(--horizon), rgb(255 176 120 / var(--dawn)), transparent 100%),
      radial-gradient(ellipse 54% calc(var(--horizon) * .6) at 50% var(--horizon), rgb(244 120 170 / var(--rose)), transparent 100%),
      linear-gradient(#152a3a00, #152a3ab0 calc(var(--horizon) * .35), #1b3a4c var(--horizon), #14242d);
  }
  svg { position: absolute; left: 0; top: 0; overflow: hidden; }
  i { position: absolute; border-radius: 50%; }
  /* Drawn at one whole size and scaled, so none is rounded to a dash. */
  .star { width: 4px; height: 4px; margin: -2px; background: #e8f6ff; opacity: .5; animation: twinkle var(--beat) ease-in-out var(--delay) infinite alternate; }
  .pattern { opacity: .75; }
  .pattern circle { fill: #f2f9ff; }
  .pattern line { stroke: #cfe6f4; stroke-width: .7; opacity: .18; transition: opacity .5s; }
  .pattern.found line { opacity: .85; }
  .flake { top: -4px; background: #fff; opacity: .7; animation: fall var(--fall) linear var(--delay) infinite; }
  @keyframes twinkle { from { opacity: .2; } to { opacity: .75; } }
  @keyframes fall { to { transform: translate(var(--drift), calc(var(--down) + 4px)); } }
  @media (prefers-reduced-motion: reduce) {
    .star { animation: none; }
    /* Snow that does not fall would only be spots. */
    .flake { display: none; }
    .pattern line { transition: none; }
  }
</style>
