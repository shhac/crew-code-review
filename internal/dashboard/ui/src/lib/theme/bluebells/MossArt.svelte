<script lang="ts">
  // One ledge's moss and the bluebells growing out of it, drawn from its
  // left end.
  import { CLUMPS, CUSHIONS } from './art';
  import clump0 from './clump-0.webp';
  import clump1 from './clump-1.webp';
  import clump2 from './clump-2.webp';
  import cushion0 from './cushion-0.webp';
  import cushion1 from './cushion-1.webp';
  import { MOSS_LINE, type Moss } from './moss';

  export let id: number;
  export let moss: Moss;
  // How far up it has come, 0 to 1.
  export let amount = 1;
  // The flowers with a bee on them.
  export let dipped: ReadonlySet<string> = new Set();

  const CLUMP_ART = [clump0, clump1, clump2];
  const CUSHION_ART = [cushion0, cushion1];
</script>

{#if moss.d}
  <g data-moss transform={amount < 1 ? `scale(1 ${amount})` : null}>
    <path class="moss" d={moss.d} stroke-width={MOSS_LINE} />
    <path class="tops" d={moss.tops} />
  </g>
{/if}
{#each moss.cushions as c (c.key)}
  {@const art = CUSHIONS[c.art]}
  <g data-cushion transform="translate({c.x} 0) scale({c.flip ? -1 : 1} 1)">
    <image href={CUSHION_ART[c.art]} x={-art.width / 2} y={-art.height} width={art.width} height={art.height} />
  </g>
{/each}
{#each moss.clumps as c (c.key)}
  {@const art = CLUMPS[c.art]}
  <g data-clump={c.key} transform="translate({c.x} 0) scale({c.flip ? -1 : 1} 1)">
    <g class="clump" class:dipped={dipped.has(`${id}:${c.key}`)} style="--dip: {1 - 1 / art.height}">
      <image href={CLUMP_ART[c.art]} x={-art.width / 2} y={-art.height} width={art.width} height={art.height} />
    </g>
  </g>
{/each}

<style>
  .moss { fill: #62a012; stroke: #2c4f0e; stroke-linejoin: round; }
  .tops { fill: #8cc626; }
  /* A bell under a perched bee dips a pixel: the clump squashed from its
     foot, eased. */
  .clump { transform-box: fill-box; transform-origin: 50% 100%; transition: transform .35s ease-out; }
  .clump.dipped { transform: scaleY(var(--dip)); }
</style>
