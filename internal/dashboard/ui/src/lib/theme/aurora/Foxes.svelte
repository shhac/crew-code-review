<script lang="ts">
  // Arctic foxes asleep along the page's ledges, or one of them alone among
  // other animals.
  import { onMount } from 'svelte';
  import { samePage, type PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { ledgeScene, placeTroupe } from '../layout';
  import Rig from '../rig/Rig.svelte';
  import { foxView } from './fox';
  import { foxRig } from './fox-rig';
  import { createFoxes, heed, reconcileFoxes, restingFoxes, stepFoxes, type Foxes } from './foxes';

  // What of the page is theirs.
  export let view: (page: PageMap) => PageMap = (page) => page;
  export let alone = false;

  let scene: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  let group: Foxes | null = null;
  let now = 0;
  let reduced = false;

  $: shown = (group?.foxes ?? []).flatMap((fox) => {
    const seen = foxView(fox, scene, now);
    return seen ? [{ fox, seen, pose: foxRig(fox, { now, still: reduced }) }] : [];
  });

  // Leaving reduced motion wakes fresh foxes; entering it lets these ones
  // sleep where they lie.
  const troupe = placeTroupe<Foxes, PageMap>({
    create: (page, time, rand) => createFoxes(page, time, rand, { alone }),
    reconcile: reconcileFoxes,
    resting: (page, previous) => restingFoxes(page, previous, { alone }),
  });

  onMount(() => {
    const stop = ledgeScene({
      motion(still) { reduced = still; group = troupe.motion(group, still); },
      measured(page, _previous, time) {
        const before = scene;
        scene = view(page);
        group = troupe.place(group, scene, samePage(scene, before), time, reduced);
      },
      frame(time, step) {
        now = time;
        if (step) group = group && stepFoxes(group, scene, time, step.dt, Math.random, step.cursor);
      },
      stroke() {},
    });
    const stopListening = onInterest((point) => { if (group && !reduced) group = heed(group, scene, now, point); });
    return () => { stop(); stopListening(); };
  });
</script>

{#each shown as { fox, seen, pose } (fox.id)}
  <Rig {pose} x={seen.x} y={seen.y} dir={seen.dir} opacity={seen.opacity} data-fox={fox.mode} data-pose={seen.pose} data-id={fox.id} />
{/each}
