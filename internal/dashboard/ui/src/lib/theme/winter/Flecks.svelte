<script lang="ts">
  import { fleckAt, type Fleck } from './puffs';

  export let flecks: readonly Fleck[];
  export let now: number;
</script>

{#each flecks as f (f.key)}
  {@const at = fleckAt(f, now)}
  {#if at}<circle data-fleck cx={at.x} cy={at.y} r={f.r} fill={f.ice ? '#cfeaf6' : '#fff'} opacity={at.opacity} />{/if}
{/each}
