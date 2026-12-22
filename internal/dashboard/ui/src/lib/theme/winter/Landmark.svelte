<script lang="ts">
  // The snowdrift on the corner of a card, and what is in it: a burrow with a
  // fox that looks out, a pine, or a snowman. Flick at either of those and the
  // snow comes off it.
  import { onMount } from 'svelte';
  import { roundedBox } from '../corners';
  import type { PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { ledgeScene } from '../layout';
  import { distance, type Cursor, type Point } from '../pointer';
  import { DRIFT, DRIFTS, FACES } from './art';
  import { createPeeker, faceOf, height, startle, stepPeeker, type Peeker } from './burrow';
  import type { Winter } from './calendar';
  import Flecks from './Flecks.svelte';
  import { onDrift, type Landmark } from './landmark';
  import { addFlecks, allSpent, burst, type Fleck } from './puffs';
  import type { SettingOf } from './setting';

  export let winter: Winter;
  export let setting: SettingOf;

  // Small, it is a heap of snow with nobody in yet.
  const HOME = 0.8;
  // Where along the picture the tail goes.
  const TAIL = { from: 0.44, to: 0.74 };
  const SHAKE_REACH = 24;
  const SHAKE_REST = 900;
  // About the middle of the pine, and of the snowman.
  const HEART: Point = { x: 0.2, y: 0.4 };

  let page: PageMap | null = null;
  let mark: Landmark | null = null;
  let peeker: Peeker | null = null;
  let cursor: Cursor | null = null;
  let flecks: Fleck[] = [];
  let now = 0;
  let reduced = false;

  $: mark = page && setting(page).landmark;
  $: card = mark && page?.floors.get(mark.floor);
  $: size = winter.landmark;
  $: home = mark?.kind === 'burrow' && size >= HOME ? onDrift(mark, DRIFT.burrow, size) : null;
  $: up = !home ? 0 : reduced ? 0.8 : peeker ? height(peeker, now) : 0;
  $: face = home && peeker && mark && !reduced ? faceOf(peeker, home, now, cursor, mark.side > 0) : FACES.ahead;

  onMount(() => {
    let shaken = -Infinity;
    const stop = ledgeScene({
      motion(still) { reduced = still; peeker = null; flecks = []; },
      measured(measured) { page = measured; },
      frame(time, step) {
        if (!step) return;
        if (home) {
          peeker = stepPeeker(peeker ?? createPeeker(time, Math.random), home, time, Math.random, step.cursor);
          cursor = step.cursor;
          now = time;
        } else if (flecks.length) {
          now = time;
          if (allSpent(flecks, time)) flecks = [];
        }
      },
      stroke(segment) {
        if (!mark || mark.kind === 'burrow' || segment.at - shaken < SHAKE_REST) return;
        const heart = onDrift(mark, HEART, size);
        if (distance(heart, segment.from, segment.to) > SHAKE_REACH) return;
        shaken = segment.at;
        now = segment.at;
        const from = [-9, 0, 9].map((dx) => ({ x: heart.x + dx, y: heart.y + Math.abs(dx) - 8 }));
        flecks = addFlecks(flecks, from.flatMap((at) => burst(at, 12, 4, segment.at, Math.random).map((f) => ({ ...f, life: f.life * 1.5 }))), segment.at);
      },
    });
    const stopListening = onInterest(() => { if (peeker) peeker = startle(peeker, performance.now(), Math.random); });
    return () => { stop(); stopListening(); };
  });
</script>

{#if mark}
  {@const k = mark.scale * size}
  <svg width="100%" height="100%" data-landmark={mark.kind} data-side={mark.side < 0 ? 'left' : 'right'}>
    <defs>
      <clipPath id="winter-burrow"><circle cx={DRIFT.burrow.x * DRIFT.width} cy={DRIFT.burrow.y * DRIFT.height} r={DRIFT.radius} /></clipPath>
      <!-- The picture carries on under the card, which cuts it to its own corner. -->
      {#if card && page}<clipPath id="winter-drift"><path clip-rule="evenodd" d="M0 0H{page.width}V{page.height}H0Z{roundedBox(card, card.y, card.base)}" /></clipPath>{/if}
      <!-- Its tail thins into the snow banked against it, rather than end on top of it. -->
      <linearGradient id="winter-tail" gradientUnits="userSpaceOnUse" x1={TAIL.from * DRIFT.width} x2={TAIL.to * DRIFT.width}><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
      <mask id="winter-melt" maskUnits="userSpaceOnUse" x="0" y="0" width={DRIFT.width} height={DRIFT.height}><rect width={DRIFT.width} height={DRIFT.height} fill="url(#winter-tail)" /></mask>
    </defs>
    <g clip-path="url(#winter-drift)"><g transform="translate({mark.x} {mark.y}) scale({-mark.side * k} {k}) translate({-DRIFT.corner.x * DRIFT.width} {-DRIFT.corner.y * DRIFT.height})">
      <image href={DRIFTS[mark.kind]} width={DRIFT.width} height={DRIFT.height} mask="url(#winter-melt)" />
      {#if home && up > 0}
        {@const cell = FACES.cell}
        <g clip-path="url(#winter-burrow)" data-peeking={up > 0.5 ? '' : undefined}>
          <svg x={DRIFT.burrow.x * DRIFT.width - cell / 2} y={DRIFT.burrow.y * DRIFT.height - cell / 2 + 2 + (1 - up) * cell} width={cell} height={cell} viewBox="{face * cell} 0 {cell} {cell}">
            <image href={FACES.src} width={cell * 5} height={cell} />
          </svg>
        </g>
      {/if}
    </g></g>
    <Flecks {flecks} {now} />
  </svg>
{/if}

<style>
  svg { position: absolute; inset: 0; }
</style>
