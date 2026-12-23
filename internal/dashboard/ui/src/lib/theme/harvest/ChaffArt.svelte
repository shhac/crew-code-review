<script lang="ts">
  // One ledge's straw and grain, drawn from its left end.
  import { GRAIN_PATH, grainOpacity, type Chaff } from './chaff';
  export let chaff: Chaff;
  export let now: number;
  export let reduced: boolean;
</script>

<path class="straw light" d={chaff.straw[0]} />
<path class="straw dark" d={chaff.straw[1]} />
<path class="node" d={chaff.nodes} />
{#each chaff.grains as g (g.key)}
  {@const opacity = grainOpacity(g, now, reduced)}
  {#if opacity > 0}
    <g class="grain" transform="translate({g.x} {-0.55}) rotate({g.tilt})" {opacity} data-grain>
      <path class="husk" d={GRAIN_PATH.body} />
      <path class="crease" d={GRAIN_PATH.crease} />
    </g>
  {/if}
{/each}

<style>
  .straw.light { fill: #e9c973; }
  .straw.dark { fill: #cfa448; }
  .node { fill: #9c7330; }
  .husk { fill: #e2a640; }
  .crease { fill: none; stroke: #8a5a1c; stroke-width: .35; stroke-linecap: round; }
</style>
