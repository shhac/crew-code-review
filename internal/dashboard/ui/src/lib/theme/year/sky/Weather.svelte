<script lang="ts">
  // What drifts, falls and flies by in the rail's sky as the year goes round.
  // All of it moves by CSS alone, on the compositor, so it costs the page
  // nothing; under reduced motion what only makes sense moving is not there.
  import { mixRgb } from '../../colour';
  import type { Point } from '../../pointer';
  import type { SkySize } from '../../sky';
  import { LEAVES } from '../art';
  import type { Year } from '../calendar';
  import type { Daylight } from '../daylight';
  import { bitsOf, flakesOf, lured, type Bit } from './rail-sky';

  export let year: Year;
  export let daylight: Daylight;
  export let home: number;
  export let sky: SkySize;
  export let cursor: Point | null;

  // A far-off bird, no more than the line of its wings.
  const FAR = 'M-6 -1.4C-4 -3 -1.6 -2 0 0C1.6 -2 4 -3 6 -1.4';
  // What only the night, or only the day, has.
  const SEEN = 0.02;

  const WING = 'M0 1C-2 -2 -5 -3 -9 -2C-7 -1 -6.5 1 -6.5 2.5C-5 1.5 -3.5 1.5 -2.6 3C-1.8 2 -.8 2 0 3.4C.8 2 1.8 2 2.6 3C3.5 1.5 5 1.5 6.5 2.5C6.5 1 7 -1 9 -2C5 -3 2 -2 0 1Z';

  $: clouds = year.clouds > 0.03 ? bitsOf(home, sky, 300, 3) : [];
  $: rain = bitsOf(home, sky, 400, 26 * year.rain);
  $: night = daylight.night > SEEN ? 1 : 0;
  $: flies = bitsOf(home, sky, 500, 11 * year.fireflies * night);
  $: meteors = bitsOf(home, sky, 600, 4 * year.meteors * night);
  $: bats = bitsOf(home, sky, 700, 4 * year.bats * night);
  $: birds = bitsOf(home, sky, 900, daylight.light > SEEN ? 3 : 0);
  $: leaves = bitsOf(home, sky, 800, 9 * year.falling);
  $: flakes = flakesOf(home, sky, year.snowfall);
  // Lit from above by day, and from below as the sun goes.
  $: cloud = mixRgb(mixRgb([122, 152, 176], [186, 204, 214], daylight.light), [236, 160, 132], 0.45 * Math.max(daylight.dawn, daylight.dusk)).join(' ');
  const across = (b: Bit) => 10 + (sky.width - 20) * b.a;
  // Low over the ground, where the grass would be.
  const flyAt = (b: Bit, at: Point | null) => lured({ x: across(b), y: sky.height - 14 - Math.min(120, sky.height * 0.5) * b.b }, at);
</script>

<div class="weather" style="--down: {sky.height}px; --over: {sky.width}px; --night: {daylight.night}; --light: {daylight.light}; --cloud: {cloud}">
  {#each clouds as b (b.i)}
    <i class="cloud" style="left: {-40 + (sky.width - 125) * b.a}px; top: {14 + b.i * Math.min(52, sky.height * 0.18) + 16 * b.b}px; opacity: {year.clouds * (0.5 + 0.4 * b.c)}; scale: {0.75 + 0.5 * b.c}; --pace: {38 + 30 * b.b}s; --delay: {-60 * b.c}s"></i>
  {/each}
  {#if year.mist > 0.03}
    <i class="mist" style="top: {sky.height - 74}px; opacity: {year.mist * 0.8}"></i>
    <i class="mist back" style="top: {sky.height - 104}px; opacity: {year.mist * 0.5}"></i>
  {/if}
  {#each rain as b (b.i)}
    <i class="rain" style="left: {across(b)}px; --fall: {0.75 + 0.5 * b.b}s; --delay: {-2 * b.c}s"></i>
  {/each}
  {#each flakes as f}
    <i class="flake" style="left: {f.x}px; width: {f.size}px; height: {f.size}px; --fall: {f.fall}s; --delay: {f.delay}s; --drift: {f.drift}px"></i>
  {/each}
  {#each leaves as b (b.i)}
    {@const leaf = LEAVES[b.i % LEAVES.length]}
    <i class="leaf" style="left: {across(b)}px; --fall: {8 + 7 * b.b}s; --delay: {-15 * b.c}s; --drift: {40 * (b.a - 0.5)}px">
      <img src={leaf.src} alt="" width={leaf.width * 0.8} height={leaf.height * 0.8} style="--turn: {2.2 + 2 * b.c}s; --from: {-60 + 40 * b.b}deg" />
    </i>
  {/each}
  {#each flies as b (b.i)}
    {@const at = flyAt(b, cursor)}
    <i class="firefly" style="translate: {at.x}px {at.y}px"><i style="--beat: {2.4 + 2.6 * b.c}s; --roam: {7 + 6 * b.a}s; --delay: {-8 * b.b}s"></i></i>
  {/each}
  {#each meteors as b (b.i)}
    <!-- The first soon enough to be seen by someone only looking in. -->
    <i class="meteor" style="left: {sky.width * 0.62 * b.a}px; top: {8 + sky.height * 0.4 * b.b}px; --every: {9 + 7 * b.c}s; --delay: {1.4 + b.i * 2.7}s"></i>
  {/each}
  {#each birds as b (b.i)}
    <i class="bird" style="top: {16 + sky.height * 0.3 * b.a}px; --flight: {34 + 20 * b.b}s; --delay: {-50 * b.c}s">
      <svg width="12" height="6" viewBox="-6 -3 12 6" style="scale: {0.95 + 0.5 * b.c}"><path d={FAR} style="--flap: {0.5 + 0.2 * b.b}s" /></svg>
    </i>
  {/each}
  {#each bats as b (b.i)}
    <i class="bat" style="top: {18 + sky.height * 0.45 * b.a}px; --flight: {8 + 6 * b.b}s; --delay: {-14 * b.c}s">
      <svg width="20" height="8" viewBox="-10 -4 20 8" style="scale: {0.9 + 0.5 * b.c}"><path d={WING} style="--flap: {0.24 + 0.1 * b.b}s" /></svg>
    </i>
  {/each}
</div>

<style>
  /* Carries on down behind the ground, and whatever has a soft edge has all of
     it inside the rail, so nothing of it stops at a line. */
  .weather { position: absolute; inset: 0; }
  i { position: absolute; }
  .cloud {
    width: 120px; height: 34px; animation: drift var(--pace) ease-in-out var(--delay) infinite alternate;
    background:
      radial-gradient(ellipse 26% 40% at 32% 58%, rgb(var(--cloud) / .42), transparent),
      radial-gradient(ellipse 30% 44% at 54% 46%, rgb(var(--cloud) / .46), transparent),
      radial-gradient(ellipse 48% 32% at 50% 66%, rgb(var(--cloud) / .4), transparent);
  }
  .mist {
    left: -30%; width: 130%; height: 74px; animation: roll 23s ease-in-out infinite alternate;
    background:
      radial-gradient(ellipse 34% 40% at 36% 60%, rgb(176 196 206 / .34), transparent),
      radial-gradient(ellipse 40% 34% at 59% 66%, rgb(176 196 206 / .4), transparent);
  }
  .back { animation-duration: 31s; animation-direction: alternate-reverse; }
  .rain { top: -12px; width: 1px; height: 11px; background: linear-gradient(transparent, rgb(176 206 230 / .6)); animation: pour var(--fall) linear var(--delay) infinite; }
  .flake { top: -4px; border-radius: 50%; background: #fff; opacity: .7; animation: fall var(--fall) linear var(--delay) infinite; }
  .leaf { top: -14px; animation: fall var(--fall) linear var(--delay) infinite; }
  .leaf img { display: block; max-width: none; rotate: var(--from); animation: flutter var(--turn) ease-in-out infinite alternate; }
  .firefly { left: 0; top: 0; opacity: var(--night); transition: translate 1.4s cubic-bezier(.3, .1, .3, 1); }
  .firefly i {
    left: -5px; top: -5px; width: 10px; height: 10px; border-radius: 50%;
    background: radial-gradient(circle, #f6ffb8 0 12%, rgb(214 255 110 / .55) 26%, transparent 70%);
    animation: wink var(--beat) ease-in-out var(--delay) infinite alternate, roam var(--roam) ease-in-out var(--delay) infinite alternate;
  }
  .meteor {
    width: 46px; height: 1.6px; border-radius: 1px; opacity: 0; rotate: 27deg;
    background: linear-gradient(90deg, transparent, #fff); animation: streak var(--every) linear var(--delay) infinite;
  }
  .bat { left: -24px; opacity: var(--night); animation: cross var(--flight) linear var(--delay) infinite; }
  .bat svg { display: block; overflow: visible; }
  .bird { left: -24px; opacity: var(--light); animation: cross var(--flight) linear var(--delay) infinite; }
  .bird svg { display: block; overflow: visible; }
  .bird path { fill: none; stroke: #0f1a20; stroke-width: 1.2; stroke-linecap: round; animation: flap var(--flap) ease-in-out infinite alternate; }
  .bat path { fill: #0a1016; stroke: rgb(150 175 215 / .5); stroke-width: .5; animation: flap var(--flap) ease-in-out infinite alternate; }

  @keyframes drift { from { transform: translateX(-30px); } to { transform: translateX(30px); } }
  @keyframes roll { from { transform: translateX(-24px); } to { transform: translateX(12px); } }
  @keyframes pour { to { transform: translate(-10px, calc(var(--down) + 14px)); } }
  @keyframes fall { to { transform: translate(var(--drift), calc(var(--down) + 16px)); } }
  @keyframes flutter { from { transform: translateX(-9px) rotate(-50deg); } to { transform: translateX(9px) rotate(60deg); } }
  @keyframes wink { from { opacity: .05; } to { opacity: 1; } }
  @keyframes roam { 0% { transform: translate(0, 0); } 35% { transform: translate(14px, -9px); } 70% { transform: translate(-6px, -16px); } 100% { transform: translate(-15px, 4px); } }
  @keyframes streak { 0% { opacity: 0; transform: none; } 1% { opacity: calc(.95 * var(--night)); } 6% { opacity: 0; transform: translateX(110px); } 100% { opacity: 0; transform: translateX(110px); } }
  @keyframes cross { 0% { transform: translate(0, 0); } 30% { transform: translate(calc(var(--over) * .35), -14px); } 60% { transform: translate(calc(var(--over) * .7), 10px); } 100% { transform: translate(calc(var(--over) + 50px), -8px); } }
  @keyframes flap { from { transform: scaleY(1.15); } to { transform: scaleY(-.35); } }
  @media (prefers-reduced-motion: reduce) {
    i, .leaf img, .bat path, .bird path { animation: none; }
    /* Things that fall or fly by would only be spots in the sky. */
    .flake, .rain, .leaf, .meteor, .bat, .bird { display: none; }
    .firefly { transition: none; }
    .firefly i { opacity: .7; }
  }
</style>
