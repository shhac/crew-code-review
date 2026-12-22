<script lang="ts">
  // The snow on one ledge, lit from above. The page's snow gradient is
  // defined once, by whoever draws the ledges.
  import { createSnowDrawing } from './snow-drawing';
  import type { Snow } from './wipe';
  export let id: number;
  export let samples: readonly Snow[];
  export let feet: readonly number[];
  export let now: number;
  export let reduced: boolean;
  const draw = createSnowDrawing();
  $: paths = draw(samples, now, feet, reduced);
</script>

<path data-snow={id} d={paths.cover} fill="url(#winter-snow)" />
<path class="shadow" d={paths.shadow} />

<style>
  .shadow { fill: #8fa9b8; }
</style>
