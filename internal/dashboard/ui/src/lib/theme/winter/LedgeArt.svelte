<script lang="ts">
  // What lies and grows on one ledge, drawn from its left end: flowers
  // standing in the snow, the snow, then frost, grass and petals on top.
  // slow and quick are the time as slow things and quick ones are drawn.
  import { STILL } from '../aurora/aurora';
  import { frostColour, glintPath, shine } from '../aurora/frost';
  import SnowCap from '../christmas/SnowCap.svelte';
  import MeadowArt from '../hares/MeadowArt.svelte';
  import { dropAt } from '../corners';
  import type { Ledge } from '../floors';
  import { EDGE, petalPath } from '../valentine/petals';
  import type { Winter } from './calendar';
  import { nodOf } from './flowers';
  import type { Ground } from './ground';

  export let id: number;
  export let ledge: Ledge;
  export let ground: Ground;
  export let winter: Winter;
  export let feet: readonly number[];
  export let slow: number;
  export let quick: number;
  export let reduced: boolean;

  $: snow = ground.snow.get(id);
  $: rime = ground.rime.get(id);
  $: meadow = ground.grass.get(id) ?? [];
  // The frost's tint moves over minutes.
  const TINT_EVERY = 1000;
  $: tinted = reduced ? STILL : Math.floor(slow / TINT_EVERY) * TINT_EVERY;
  $: colour = frostColour(tinted);
</script>

{#each ground.flowers.get(id) ?? [] as p (p.key)}
  <image data-flower={p.kind} href={p.picture.src} x={p.x - p.picture.width / 2} y={dropAt(ledge, p.x) + 1 - p.picture.height} width={p.picture.width} height={p.picture.height} transform="rotate({reduced ? 0 : nodOf(p, quick)} {p.x} 0)" />
{/each}
{#if snow}<SnowCap {id} samples={snow} {feet} now={slow} {reduced} />{/if}
{#if rime?.d}
  <path class="rime" d={rime.d} stroke={colour} opacity={0.75 * winter.frost} />
  {#if !reduced}
    {#each rime.glints as g (g.key)}
      <path class="glint" transform="translate({g.x} -2)" opacity={shine(g, slow) * winter.frost} d={glintPath(g.size)} />
    {/each}
  {/if}
{/if}
{#if meadow.length}<MeadowArt {meadow} left={ledge.left} now={slow} {reduced} />{/if}
{#each ground.petals.get(id) ?? [] as p (p.key)}
  <path class="petal" transform="translate({p.x} {dropAt(ledge, p.x)})" d={petalPath(p)} fill={p.fill} stroke={EDGE} />
{/each}

<style>
  .rime { fill: none; stroke-width: 1; stroke-linecap: round; }
  .glint { fill: #fff; }
  .petal { stroke-width: .5; stroke-linejoin: round; }
</style>
