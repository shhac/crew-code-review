<script lang="ts">
  // A slider through the year, day by day, and one through the hours of one,
  // for a look at how it changes. Only
  // ever here for someone who asked for it (tour.ts).
  import { onDestroy } from 'svelte';
  import { season, setOf } from './theme';
  import { holdHour, hour } from './year/clock';
  import { dateOf, dayIndex, LAST_DAY } from './year/calendar';

  const PACE = 200;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let day = dayIndex($season.day) ?? 0;
  let timer = 0;

  $: date = dateOf(day);
  $: label = `${Number(date.slice(3))} ${MONTHS[Number(date.slice(0, 2)) - 1]}`;
  $: show(date);
  $: clock = `${String(Math.floor($hour)).padStart(2, '0')}:${String(Math.floor(($hour % 1) * 60)).padStart(2, '0')}`;

  function show(to: string) {
    season.update((now) => ({ ...now, theme: setOf(to) ?? now.theme, day: to }));
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  function play() {
    if (timer) { stop(); return; }
    timer = window.setInterval(() => { day = day >= LAST_DAY ? 0 : day + 1; }, PACE);
  }
  const elsewhere = () => season.update((now) => ({ ...now, seed: Math.floor(Math.random() * 1e6) }));
  onDestroy(stop);
</script>

<div class="tour" role="group" aria-label="The year, day by day">
  <button type="button" on:click={play}>{timer ? 'Pause' : 'Play'}</button>
  <input type="range" min="0" max={LAST_DAY} bind:value={day} aria-label="Day of the year" aria-valuetext={label} />
  <output>{label}</output>
  <input class="hours" type="range" min="0" max="23.75" step="0.25" value={$hour} on:input={(e) => holdHour(e.currentTarget.valueAsNumber)} aria-label="Hour of the day" aria-valuetext={clock} />
  <output class="clock">{clock}</output>
  <button type="button" on:click={elsewhere}>Another machine</button>
</div>

<style>
  .tour {
    position: fixed; z-index: 60; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 14px; align-items: center;
    padding: 10px 16px; border-radius: 12px; background: rgba(12, 16, 15, .92); border: 1px solid var(--accent-edge); font-size: 13px;
  }
  input { width: min(360px, 40vw); accent-color: var(--accent); }
  .hours { width: min(160px, 18vw); }
  output { min-width: 104px; }
  .clock { min-width: 40px; }
</style>
