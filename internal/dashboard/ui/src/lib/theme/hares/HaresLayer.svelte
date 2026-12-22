<script lang="ts">
  // Mad March hares over the page: grass and daffodil shoots along the
  // ledges, and brown hares among them. The layer takes no pointer events.
  import { onMount } from 'svelte';
  import type { Ledge } from '../floors';
  import Geometry from '../Geometry.svelte';
  import { ledgeScene } from '../layout';
  import { brush, reconcileMeadows, type Meadow } from './grass';
  import HareTroupe from './HareTroupe.svelte';
  import MeadowArt from './MeadowArt.svelte';

  let floors: ReadonlyMap<number, Ledge> = new Map();
  let meadows: ReadonlyMap<number, Meadow> = new Map();
  let now = 0;
  let reduced = false;

  onMount(() => ledgeScene({
    motion(still) { reduced = still; },
    measured(page) {
      floors = page.floors;
      meadows = reconcileMeadows(floors, page.obstacles, meadows);
    },
    frame(time) { now = time; },
    stroke(segment) { meadows = brush(meadows, floors, segment); },
  }));
</script>

<div class="seasonal-overlay" aria-hidden="true" data-hares>
  <Geometry {floors} />
  <svg width="100%" height="100%">
    {#each [...meadows] as [id, meadow] (id)}
      {@const f = floors.get(id)}
      {#if f && meadow.length}
        <g transform="translate({f.left} {f.y})">
          <MeadowArt {meadow} left={f.left} {now} {reduced} />
        </g>
      {/if}
    {/each}
  </svg>
  <HareTroupe />
</div>

<style>
  svg { position: absolute; inset: 0; }
</style>
