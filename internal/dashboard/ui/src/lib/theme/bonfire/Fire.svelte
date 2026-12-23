<script lang="ts">
  // A bonfire with its guy and a plate of toffee apples on the rail. The art
  // is unlit; the flames and sparks are drawn here.
  import bonfire from './bonfire.webp';
  import toffeeApples from './toffee-apples.webp';

  // Flame tongues along the base of the stack, in the stage's pixels: x, the
  // tongue's height, its beat and delay. Measured against bonfire.webp's
  // logs; regenerated art means placing them again.
  const tongues = [
    [24, 18, 1.1, 0], [33, 26, 1.4, -0.5], [42, 30, 1.2, -0.2], [51, 24, 1.5, -0.8], [60, 16, 1.0, -0.3],
  ];
  const embers = [[30, 0], [40, -1.3], [48, -0.6], [36, -2.1], [55, -1.7]];
</script>

<div class="stage">
    <span class="glow"></span>
    <img class="bonfire" src={bonfire} alt="" width="80" height="92" />
    <svg class="flames" width="88" height="40" viewBox="0 0 88 40">
      {#each tongues as [x, h, beat, delay]}
        <g class="tongue" style="--beat: {beat}s; --delay: {delay}s; transform-origin: {x}px 40px">
          <path d="M{x} {40 - h}C{x + 3} {40 - h * 0.6} {x + 7} {40 - h * 0.35} {x + 7} 34A7 6 0 0 1 {x - 7} 34C{x - 7} {40 - h * 0.35} {x - 3} {40 - h * 0.6} {x} {40 - h}Z" fill="#ff8a2a" />
          <path d="M{x} {40 - h * 0.55}C{x + 2} {40 - h * 0.35} {x + 4} {40 - h * 0.2} {x + 4} 35A4 4 0 0 1 {x - 4} 35C{x - 4} {40 - h * 0.2} {x - 2} {40 - h * 0.35} {x} {40 - h * 0.55}Z" fill="#ffe27a" />
        </g>
      {/each}
    </svg>
    {#each embers as [x, delay]}
      <span class="spark" style="left: {x}px; --delay: {delay}s"></span>
    {/each}
    <img class="apples" src={toffeeApples} alt="" width="54" height="34" />
</div>

<style>
  .stage { position: relative; width: 168px; height: 92px; }
  img { display: block; position: absolute; max-width: none; }
  .bonfire { left: 4px; top: 0; }
  .apples { left: 108px; bottom: 0; }
  .flames { position: absolute; left: 0; top: 54px; overflow: visible; }
  .tongue { animation: lick var(--beat) ease-in-out var(--delay) infinite alternate; }
  .glow {
    position: absolute; left: -46px; top: 10px; width: 180px; height: 132px;
    background: radial-gradient(closest-side, rgba(255, 140, 40, .34), rgba(255, 120, 30, .12) 50%, transparent);
    animation: breathe 2.2s ease-in-out infinite alternate;
  }
  .spark {
    position: absolute; top: 70px; width: 2px; height: 2px; border-radius: 50%; opacity: 0;
    background: #ffd27a; box-shadow: 0 0 3px rgba(255, 190, 90, .8);
    animation: rise 2.6s ease-out var(--delay) infinite;
  }
  @keyframes lick {
    0% { transform: scale(1, 1) skewX(0deg); }
    40% { transform: scale(.92, 1.12) skewX(-5deg); }
    100% { transform: scale(1.05, .9) skewX(4deg); }
  }
  @keyframes breathe { from { opacity: .7; } to { opacity: 1; } }
  @keyframes rise {
    0% { transform: translate(0, 0); opacity: 0; }
    15% { opacity: .9; }
    100% { transform: translate(6px, -64px); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .tongue, .glow { animation: none; }
    .spark { display: none; }
  }
</style>
