<script lang="ts">
  // The hares themselves, grazing, boxing and chasing ledge to ledge, or one
  // alone among other animals.
  import { onMount } from 'svelte';
  import { samePage, type PageMap } from '../floors';
  import { ledgeScene, placeTroupe, restOf } from '../layout';
  import type { Cursor } from '../pointer';
  import { easeGazes } from '../rig/gaze';
  import Rig from '../rig/Rig.svelte';
  import { gazeAt, hareRig } from './hare-rig';
  import { createHares, hareViews, reconcileHares, restingHares, stepHares, type HareView, type Hares } from './hares';

  // What of the page is theirs.
  export let view: (page: PageMap) => PageMap = (page) => page;
  export let alone = false;

  let scene: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  let group: Hares | null = null;
  let now = 0;
  let reduced = false;
  // How far each hare's head is turned toward the cursor, eased so it turns
  // smoothly rather than snapping.
  let gazes: ReadonlyMap<number, number> = new Map();
  // Poses that look about; the others keep their heads to what they do.
  const LOOKING = new Set(['sit', 'alert']);

  $: views = group ? hareViews(group, scene) : [];
  $: shown = views.map((seen) => ({ seen, pose: hareRig({ pose: seen.pose, walked: seen.hare.walked, seed: seen.hare.seed, leapt: seen.leapt }, { now, gaze: gazes.get(seen.hare.id) ?? 0, still: reduced }) }));

  function gazing(list: readonly HareView[], cursor: Cursor | null, dt: number): ReadonlyMap<number, number> {
    return easeGazes(list, (v) => v.hare.id, (v) => (LOOKING.has(v.pose) ? gazeAt(v.dir, v, cursor) : 0), gazes, dt);
  }

  // Leaving reduced motion brings fresh hares; entering it sits these ones
  // where they are.
  const troupe = placeTroupe<Hares, PageMap>({
    create: (page, time, rand) => createHares(page, time, rand, { alone }),
    reconcile: reconcileHares,
    resting: (page, previous) => restingHares(page, previous, { alone }),
  });

  // Doing nothing quick.
  const RESTING: ReadonlySet<string> = new Set(['graze', 'sit', 'standoff']);

  onMount(() => ledgeScene({
    motion(still) { reduced = still; group = troupe.motion(group, still); },
    measured(page, _previous, time) {
      const before = scene;
      scene = view(page);
      group = troupe.place(group, scene, samePage(scene, before), time, reduced);
    },
    frame(time, step) {
      now = time;
      if (!step) return;
      group = group && stepHares(group, scene, time, step.dt, Math.random, step.cursor);
      gazes = gazing(group ? hareViews(group, scene) : [], step.cursor, step.dt);
      return restOf(group?.hares, RESTING);
    },
    stroke() {},
  }));
</script>

{#each shown as { seen, pose } (seen.hare.id)}
  <Rig {pose} x={seen.x} y={seen.y} dir={seen.dir} opacity={seen.opacity} data-hare={seen.hare.mode} data-pose={seen.pose} data-id={seen.hare.id} />
{/each}
