<script lang="ts">
  // The year over the page: one scene that changes a little every day. What
  // there is of anything on a day is in calendar.ts; this draws it. The
  // layer takes no pointer events.
  import { onDestroy } from 'svelte';
  import Geometry from '../Geometry.svelte';
  import type { PageMap } from '../floors';
  import { layOutAgain } from '../layout';
  import { season } from '../theme';
  import { yearOn } from './calendar';
  import { hour } from './clock';
  import { daylightAt } from './daylight';
  import Ground from './Ground.svelte';
  import Landmark from './Landmark.svelte';
  import { paint } from './paint';
  import { partsOf } from './parts';
  import { homeOf } from './place';
  import { settingFor } from './setting';

  // Injected by the synthetic lab: the robins' clock and chance, and nothing
  // happening that it did not ask for.
  export let clock: () => number = () => performance.now();
  export let random: () => number = Math.random;
  export let lively = true;

  let page: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  $: year = yearOn($season.day, $season.easter || undefined);
  $: home = homeOf($season.seed);
  $: setting = settingFor(year, home);
  $: parts = partsOf(year);
  $: host = (p: PageMap) => setting(p).host;
  // With no ledge to spare for it, the guest has nowhere to be.
  $: guest = (p: PageMap): PageMap => setting(p).guest ?? { ...p, floors: new Map() };

  $: unpaint = paint(year, daylightAt(year.day, $hour), $season.day);
  $: if (year && home >= 0) layOutAgain();
  onDestroy(() => unpaint());
</script>

<!-- Under the rest, whose bank and flowers stand in what these lay down. -->
{#each parts as part (part.key)}
  {#await part.load() then { default: Part }}<Part amount={part.amount} animals={part.animals} view={part.animals === 'alone' ? guest : host} />{/await}
{/each}
<div class="seasonal-overlay" aria-hidden="true" data-species={year.species} data-guest={year.guest ?? undefined}>
  <Geometry floors={page.floors} />
  <Ground {year} {setting} seed={$season.seed} {lively} bind:page />
  <Landmark {year} {setting} />
  <!-- Any of the animals changing, these are placed afresh. -->
  {#key `${year.species} ${year.guest}`}
    {#if year.guest === 'fox'}
      {#await import('../aurora/Foxes.svelte') then { default: Foxes }}<Foxes view={guest} alone />{/await}
    {:else if year.guest === 'hare'}
      {#await import('../hares/HareTroupe.svelte') then { default: Hares }}<Hares view={guest} alone />{/await}
    {/if}
    {#if year.species === 'robins'}
      {#await import('../christmas/Robins.svelte') then { default: Robins }}<Robins view={host} {clock} {random} {lively} />{/await}
    {:else if year.species === 'foxes'}
      {#await import('../aurora/Foxes.svelte') then { default: Foxes }}<Foxes view={host} />{/await}
    {:else if year.species === 'cupids'}
      {#await import('../valentine/Cupids.svelte') then { default: Cupids }}<Cupids view={host} />{/await}
    {:else if year.species === 'hares'}
      {#await import('../hares/HareTroupe.svelte') then { default: Hares }}<Hares view={host} />{/await}
    {/if}
  {/key}
</div>
