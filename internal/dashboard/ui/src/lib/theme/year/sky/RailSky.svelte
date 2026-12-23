<script lang="ts">
  // The rail's sky, by day and by night: the sun, then stars and a moon, the
  // northern lights in January, fireworks for the New Year and the bonfire,
  // and the weather. sky is the part over the horizon; the night's
  // own colours carry on under it, behind whatever is there.
  import { onMount } from 'svelte';
  import { rgb } from '../../colour';
  import { curtains, drawCurtains, STILL } from './aurora';
  import { LIFE, nextBurst, rocket, sparks, stillBurst, type Burst, type Spark } from './fireworks';
  import { sceneLoop } from '../../lifecycle';
  import { apart } from '../../math';
  import type { Point } from '../../pointer';
  import type { SkySize } from '../../sky';
  import { moonAt, type Year } from '../calendar';
  import type { Daylight } from '../daylight';
  import { constellationOf, highOf, lowOf, moonOf, moonPath, starsOf, sunOf } from './rail-sky';
  import Weather from './Weather.svelte';

  export let year: Year;
  export let daylight: Daylight;
  export let home: number;
  export let sky: SkySize;
  // Where the tree's top is, down from the sky's own.
  export let treetop: number;
  // The cursor, in the sky's own coordinates.
  export let cursor: Point | null;

  // The lights drift over many seconds, so they are drawn this often.
  const LIGHTS_EVERY = 80;
  const LIGHTS_DEEP = 230;
  // How much of the sky's size they are drawn at.
  const LIGHTS_SCALE = 0.5;
  const LOOK = 58;
  // How strongly the sun colours the sky where it goes up and down.
  const GLOW = 0.55;
  // The dark plains on the moon, as shares of its size.
  const SEAS = [[-0.34, -0.3, 0.34, 0.26], [0.16, -0.46, 0.22, 0.16], [-0.5, 0.18, 0.2, 0.3], [0.38, 0.02, 0.24, 0.3], [0.08, 0.52, 0.18, 0.12]] as const;

  let lights: HTMLCanvasElement | null = null;
  let bursting: Spark[] = [];
  let trail: ReturnType<typeof rocket> = null;
  let colour = '#f4c25b';

  $: lit = { width: sky.width, height: Math.min(LIGHTS_DEEP, sky.height) };
  // Too faint to see, none of the night's own things are there at all.
  $: dark = daylight.night > 0.02;
  $: aurora = year.aurora * daylight.night;
  $: hasLights = aurora > 0.02 && lit.height >= 90;
  $: hasFireworks = year.fireworks && daylight.night > 0.5 && sky.height >= 110;
  $: stars = starsOf(home, sky, year.stars);
  $: pattern = constellationOf(home, sky, treetop);
  $: sun = sunOf(sky, daylight.sun);
  $: moon = moonOf(sky, year.harvest, daylight.moon);
  $: high = highOf(daylight.light).join(' ');
  $: phase = moonAt(year.day);
  $: found = !!cursor && !!pattern && pattern.stars.some((s) => cursor && apart(s, cursor) < LOOK);

  function draw(now: number) {
    const ctx = lights?.getContext('2d');
    if (ctx) drawCurtains(ctx, curtains(lit, now), LIGHTS_SCALE);
  }

  onMount(() => {
    let burst: Burst | null = null, drawn = -Infinity;
    const loop = sceneLoop((now, reduced) => {
      if (hasLights && (reduced || now - drawn >= LIGHTS_EVERY)) { drawn = now; draw(reduced ? STILL : now); }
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
  $: if (year && daylight && sky && lights !== undefined) redraw();
</script>

<div class="night" style="--horizon: {sky.height}px; --high: {high}; --low: {rgb(lowOf(year.horizon, daylight.light))}; --dawn: {daylight.dawn * GLOW}; --rose: {year.rose * 0.3}; --dusk: {daylight.dusk * GLOW}"></div>
{#if dark}
  <div class="stars" style="opacity: {daylight.night}">
    {#each stars as s}
      <i class="star" style="left: {s.x}px; top: {s.y}px; scale: {s.r / 2}; --beat: {s.beat}s; --delay: {s.delay}s"></i>
    {/each}
  </div>
{/if}
{#if hasLights}
  <canvas data-aurora bind:this={lights} width={Math.round(lit.width * LIGHTS_SCALE)} height={Math.round(lit.height * LIGHTS_SCALE)} style="width: {lit.width}px; height: {lit.height}px; opacity: {aurora}"></canvas>
{/if}
<!-- Their glow carries on behind the ground they go down into. -->
<svg class="orbs" width={sky.width} height={sky.height}>
  {#if sun}
    <defs><radialGradient id="year-sunshine"><stop offset=".3" stop-color={sun.colour} stop-opacity=".45" /><stop offset="1" stop-color={sun.colour} stop-opacity="0" /></radialGradient></defs>
    <g data-sun transform="translate({sun.x} {sun.y})" opacity={sun.opacity}>
      <circle r={sun.r * 3.4} fill="url(#year-sunshine)" />
      <circle r={sun.r} fill={sun.colour} />
    </g>
  {/if}
  {#if moon}
    <defs>
      <radialGradient id="year-halo"><stop offset=".4" stop-color={moon.colour} stop-opacity=".3" /><stop offset="1" stop-color={moon.colour} stop-opacity="0" /></radialGradient>
      <clipPath id="year-moonlit"><path d={moonPath(moon.r, phase.lit, phase.waxing)} /></clipPath>
    </defs>
    <g data-moon transform="translate({moon.x} {moon.y}) rotate(-18)" opacity={moon.opacity}>
      <circle r={moon.r * 2.4} fill="url(#year-halo)" opacity={phase.lit} />
      <circle r={moon.r} fill="#3b4d59" opacity=".7" />
      <g clip-path="url(#year-moonlit)">
        <circle r={moon.r} fill={moon.colour} />
        {#each SEAS as [x, y, rx, ry]}<ellipse cx={x * moon.r} cy={y * moon.r} rx={rx * moon.r} ry={ry * moon.r} fill="#7a5a34" opacity=".16" />{/each}
      </g>
    </g>
  {/if}
</svg>
<svg width={sky.width} height={sky.height}>
  {#if pattern && dark}
    <g class="pattern" class:found data-constellation style="--night: {daylight.night}">
      {#each pattern.lines as [a, b]}<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />{/each}
      {#each pattern.stars as s}<circle cx={s.x} cy={s.y} r="1.5" />{/each}
    </g>
  {/if}
  {#if trail}
    <line x1={trail.x} y1={trail.y1} x2={trail.x} y2={trail.y2} stroke="#ffd9a0" stroke-width="1.2" stroke-linecap="round" opacity={trail.opacity} />
  {/if}
  {#each bursting as s}
    <line data-spark x1={s.tx} y1={s.ty} x2={s.x} y2={s.y} stroke={colour} stroke-width={s.r * 2} stroke-linecap="round" opacity={s.opacity} />
  {/each}
</svg>
<Weather {year} {daylight} {home} {sky} {cursor} />

<style>
  .night {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 52% calc(var(--horizon) * .42) at 50% var(--horizon), rgb(255 176 120 / var(--dawn)), transparent 100%),
      radial-gradient(ellipse 54% calc(var(--horizon) * .6) at 50% var(--horizon), rgb(244 120 170 / var(--rose)), transparent 100%),
      radial-gradient(ellipse 70% calc(var(--horizon) * .5) at 50% var(--horizon), rgb(255 140 110 / var(--dusk)), transparent 100%),
      linear-gradient(rgb(var(--high) / 0), rgb(var(--high) / .69) calc(var(--horizon) * .35), var(--low) var(--horizon), #14242d);
  }
  canvas { position: absolute; left: 0; top: 0; }
  svg { position: absolute; left: 0; top: 0; overflow: hidden; }
  .orbs { overflow: visible; }
  .stars { position: absolute; inset: 0; }
  i { position: absolute; border-radius: 50%; }
  /* Drawn at one whole size and scaled, so none is rounded to a dash. */
  .star { width: 4px; height: 4px; margin: -2px; background: #e8f6ff; opacity: .5; animation: twinkle var(--beat) ease-in-out var(--delay) infinite alternate; }
  .pattern { opacity: calc(.75 * var(--night)); }
  .pattern circle { fill: #f2f9ff; }
  .pattern line { stroke: #cfe6f4; stroke-width: .7; opacity: .18; transition: opacity .5s; }
  .pattern.found line { opacity: .85; }
  @keyframes twinkle { from { opacity: .2; } to { opacity: .75; } }
  @media (prefers-reduced-motion: reduce) {
    .star { animation: none; }
    .pattern line { transition: none; }
  }
</style>
