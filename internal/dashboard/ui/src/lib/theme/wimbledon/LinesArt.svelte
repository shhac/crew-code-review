<script lang="ts">
  // One ledge's court lines, drawn from its left end.
  import { LINE, linesPath, wornOf, wornPath, type Lines } from './lines';
  export let lines: Lines;
</script>

<path class="chalk" d={linesPath(lines)} stroke-width={LINE} />
{#each wornOf(lines) as s (s.key)}
  <path class="chalk worn" d={wornPath(s)} stroke-width={LINE} style="opacity: {0.15 + 0.2 * s.tone}" />
{/each}

<style>
  .chalk { fill: none; stroke: #f4f4ec; opacity: .7; }
</style>
