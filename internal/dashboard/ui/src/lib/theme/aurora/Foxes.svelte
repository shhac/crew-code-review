<script lang="ts">
  // Arctic foxes asleep along the page's ledges, or one of them alone among
  // other animals.
  import { onMount } from 'svelte';
  import { samePage, type PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { ledgeScene, placeTroupe, restOf } from '../layout';
  import Rig from '../rig/Rig.svelte';
  import { foxView, type Fox } from './fox';
  import type { Cursor } from '../pointer';
  import { easeGazes } from '../rig/gaze';
  import { foxRig, gazeAt } from './fox-rig';
  import { createFoxes, heed, reconcileFoxes, restingFoxes, stepFoxes, type Foxes } from './foxes';

  // What of the page is theirs.
  export let view: (page: PageMap) => PageMap = (page) => page;
  export let alone = false;

  let scene: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  let group: Foxes | null = null;
  let now = 0;
  let reduced = false;
  // How far each one's head is turned toward the cursor, eased.
  let gazes: ReadonlyMap<number, number> = new Map();

  $: shown = (group?.foxes ?? []).flatMap((fox) => {
    const seen = foxView(fox, scene, now);
    return seen ? [{ fox, seen, pose: foxRig(fox, { now, gaze: gazes.get(fox.id) ?? 0, still: reduced }) }] : [];
  });

  function gazing(foxes: readonly Fox[], cursor: Cursor | null, dt: number): ReadonlyMap<number, number> {
    return easeGazes(foxes, (fox) => fox.id, (fox) => {
      const seen = fox.mode === 'sit' ? foxView(fox, scene, now) : null;
      return seen ? gazeAt(seen.dir, seen, cursor) : 0;
    }, gazes, dt);
  }

  // Leaving reduced motion wakes fresh foxes; entering it lets these ones
  // sleep where they lie.
  const troupe = placeTroupe<Foxes, PageMap>({
    create: (page, time, rand) => createFoxes(page, time, rand, { alone }),
    reconcile: reconcileFoxes,
    resting: (page, previous) => restingFoxes(page, previous, { alone }),
  });

  // Doing nothing quick.
  const RESTING: ReadonlySet<string> = new Set(['asleep', 'away', 'sit']);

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
        if (!step || !group) return;
        group = stepFoxes(group, scene, time, step.dt, Math.random, step.cursor);
        gazes = gazing(group.foxes, step.cursor, step.dt);
        return restOf(group.foxes, RESTING);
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
