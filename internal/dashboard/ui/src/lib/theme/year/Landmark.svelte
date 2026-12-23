<script lang="ts">
  // The bank of moss on the corner of a card, and what is in it: a burrow,
  // where a fox looks out all winter and a mouse the rest of the year, a
  // pine, or a stick that is a snowman once the snow has drifted over it all.
  // Flick at either of those and bits come off it.
  import { onMount } from 'svelte';
  import type { PageMap } from '../floors';
  import { onInterest } from '../interest';
  import { ledgeScene } from '../layout';
  import { distance, type Cursor, type Point } from '../pointer';
  import { bankOf, DRIFT, driftOf, FACES, FOX, MOUSE } from './art';
  import { createPeeker, faceOf, height, startle, stepPeeker, type Peeker } from './burrow';
  import type { Year } from './calendar';
  import Flecks from './Flecks.svelte';
  import { inPicture, type Landmark } from './landmark';
  import { addFlecks, allSpent, burst, type Fleck } from './puffs';
  import type { SettingOf } from './setting';

  export let year: Year;
  export let setting: SettingOf;

  // The fox has the burrow while it is snowed up.
  const SNOWED_UP = 0.8;
  const MOSS = '#9ac23c';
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
  $: snowy = year.drift >= SNOWED_UP;
  $: door = mark?.kind === 'burrow' ? inPicture(mark, DRIFT.burrow) : null;
  $: drift = mark && driftOf(mark.kind, year.drift);
  $: up = !door ? 0 : reduced ? 0.8 : peeker ? height(peeker, now) : 0;
  $: face = door && peeker && mark && !reduced ? faceOf(peeker, door, now, cursor, mark.side > 0) : FACES.ahead;

  onMount(() => {
    let shaken = -Infinity;
    const stop = ledgeScene({
      motion(still) { reduced = still; peeker = null; flecks = []; },
      measured(measured) { page = measured; },
      frame(time, step) {
        if (!step) return;
        if (door) {
          peeker = stepPeeker(peeker ?? createPeeker(time, Math.random), door, time, Math.random, step.cursor);
          cursor = step.cursor;
          now = time;
        } else if (flecks.length) {
          now = time;
          if (allSpent(flecks, time)) flecks = [];
        }
      },
      stroke(segment) {
        if (!mark || mark.kind === 'burrow' || segment.at - shaken < SHAKE_REST) return;
        const heart = inPicture(mark, HEART);
        if (distance(heart, segment.from, segment.to) > SHAKE_REACH) return;
        shaken = segment.at;
        now = segment.at;
        const from = [-9, 0, 9].map((dx) => ({ x: heart.x + dx, y: heart.y + Math.abs(dx) - 8 }));
        flecks = addFlecks(flecks, from.flatMap((at) => burst(at, 12, 4, segment.at, Math.random, { colour: snowy ? undefined : MOSS }).map((f) => ({ ...f, life: f.life * 1.5 }))), segment.at);
      },
    });
    const stopListening = onInterest(() => { if (peeker) peeker = startle(peeker, performance.now(), Math.random); });
    return () => { stop(); stopListening(); };
  });
</script>

{#if mark}
  {@const k = mark.scale}
  <svg width="100%" height="100%" data-landmark={mark.kind} data-side={mark.side < 0 ? 'left' : 'right'}>
    <defs><clipPath id="year-burrow"><circle cx={DRIFT.burrow.x * DRIFT.width} cy={DRIFT.burrow.y * DRIFT.height} r={DRIFT.radius} /></clipPath></defs>
    <g transform="translate({mark.x} {mark.y}) scale({-mark.side * k} {k}) translate({-DRIFT.corner.x * DRIFT.width} {-DRIFT.corner.y * DRIFT.height})">
      {#if year.drift < 1}<image data-bank={year.bank} href={bankOf(mark.kind, year.bank)} width={DRIFT.width} height={DRIFT.height} />{/if}
      {#if drift}<image data-drift href={drift} width={DRIFT.width} height={DRIFT.height} />{/if}
      {#if door && up > 0}
        {@const cell = FACES.cell}
        <g clip-path="url(#year-burrow)" data-resident={snowy ? 'fox' : 'mouse'} data-peeking={up > 0.5 ? '' : undefined}>
          <svg x={DRIFT.burrow.x * DRIFT.width - cell / 2} y={DRIFT.burrow.y * DRIFT.height - cell / 2 + 2 + (1 - up) * cell} width={cell} height={cell} viewBox="{face * cell} 0 {cell} {cell}">
            <image href={snowy ? FOX : MOUSE} width={cell * 5} height={cell} />
          </svg>
        </g>
      {/if}
    </g>
    <Flecks {flecks} {now} />
  </svg>
{/if}

<style>
  svg { position: absolute; inset: 0; }
</style>
