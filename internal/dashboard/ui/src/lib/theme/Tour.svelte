<script lang="ts">
  // A slider through winter, day by day, for a look at how it changes. Only
  // ever here for someone who asked for it (tour.ts).
  import { onDestroy } from 'svelte';
  import { season, setOf } from './theme';
  import { dateOf, dayIndex, LAST_DAY } from './winter/calendar';

  const PACE = 350;
  const MONTHS: Record<string, string> = { '12': 'December', '01': 'January', '02': 'February' };
  let day = dayIndex($season.day) ?? 0;
  let timer = 0;

  $: date = dateOf(day);
  $: label = `${Number(date.slice(3))} ${MONTHS[date.slice(0, 2)]}`;
  $: show(date);

  function show(to: string) {
    season.update((now) => ({ ...now, theme: setOf(to) ?? now.theme, day: to }));
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  function play() {
    if (timer) { stop(); return; }
    if (day >= LAST_DAY) day = 0;
    timer = window.setInterval(() => { if (day >= LAST_DAY) stop(); else day += 1; }, PACE);
  }
  const elsewhere = () => season.update((now) => ({ ...now, seed: Math.floor(Math.random() * 1e6) }));
  onDestroy(stop);
</script>

<div class="tour" role="group" aria-label="Winter, day by day">
  <button type="button" on:click={play}>{timer ? 'Pause' : 'Play'}</button>
  <input type="range" min="0" max={LAST_DAY} bind:value={day} aria-label="Day of winter" aria-valuetext={label} />
  <output>{label}</output>
  <button type="button" on:click={elsewhere}>Another machine</button>
</div>

<style>
  .tour {
    position: fixed; z-index: 60; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 14px; align-items: center;
    padding: 10px 16px; border-radius: 12px; background: rgba(12, 16, 15, .92); border: 1px solid var(--accent-edge); font-size: 13px;
  }
  input { width: min(360px, 40vw); accent-color: var(--accent); }
  output { min-width: 92px; }
</style>
