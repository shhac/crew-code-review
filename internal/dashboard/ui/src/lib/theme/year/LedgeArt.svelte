<script lang="ts">
  // What lies and grows on one ledge, drawn from its left end: flowers and
  // frost standing in the snow, the snow, then the rime, grass and whatever
  // has fallen on top.
  // slow and quick are the time as slow things and quick ones are drawn.
  import { STILL } from '../aurora/aurora';
  import { frostColour, glintPath, shine } from '../aurora/frost';
  import SnowCap from '../christmas/SnowCap.svelte';
  import MeadowArt from '../hares/MeadowArt.svelte';
  import { dropAt } from '../corners';
  import type { Ledge } from '../floors';
  import type { Year } from './calendar';
  import { standing } from './ferns';
  import { nodOf, shownAs } from './flowers';
  import type { Ground } from './ground';
  import { scrapAt } from './litter';

  export let id: number;
  export let ledge: Ledge;
  export let ground: Ground;
  export let year: Year;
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
  {@const now = Math.max(slow, quick)}
  {@const { picture, scale } = reduced ? p : shownAs(p, now)}
  <image data-flower={p.kind} href={picture.src} x={-picture.width / 2} y={-picture.height} width={picture.width} height={picture.height}
    transform="translate({p.x} {dropAt(ledge, p.x) + 1}) rotate({reduced ? 0 : nodOf(p, now)}) scale({scale * p.flip} {scale})" />
{/each}
{#each ground.ferns.get(id) ?? [] as p (p.key)}
  {@const up = reduced ? 1 : standing(p, Math.max(slow, quick))}
  <image data-fern href={p.picture.src} x={-p.picture.width / 2} y={-p.picture.height} width={p.picture.width} height={p.picture.height}
    transform="translate({p.x} {dropAt(ledge, p.x) + 1}) scale({p.scale * p.flip * (0.5 + 0.5 * up)} {p.scale * up})" opacity={0.9 * Math.min(1, 0.3 + up)} />
{/each}
{#if snow}<SnowCap {id} samples={snow} {feet} now={slow} {reduced} />{/if}
{#if rime?.d}
  <path class="rime" d={rime.d} stroke={colour} opacity={0.75 * year.frost} />
  {#if !reduced}
    {#each rime.glints as g (g.key)}
      <path class="glint" transform="translate({g.x} -2)" opacity={shine(g, slow) * year.frost} d={glintPath(g.size)} />
    {/each}
  {/if}
{/if}
{#if meadow.length}<MeadowArt {meadow} left={ledge.left} now={slow} {reduced} />{/if}
{#each ground.litter.get(id) ?? [] as p (p.key)}
  {@const at = scrapAt(p, reduced ? Infinity : Math.max(slow, quick))}
  <image data-litter={p.kind} href={p.picture.src} x={-p.picture.width / 2} y={-p.picture.height / 2} width={p.picture.width} height={p.picture.height}
    transform="translate({at.x} {at.y + dropAt(ledge, at.x)}) rotate({at.turn}) scale({p.scale * p.flip} {p.scale})" />
{/each}

<style>
  .rime { fill: none; stroke-width: 1; stroke-linecap: round; }
  .glint { fill: #fff; }
</style>
