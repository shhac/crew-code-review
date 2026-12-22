<script lang="ts">
  // Winter over the page, from the first of December to the end of February:
  // one scene that changes a little every day. What there is of anything on
  // a day is in calendar.ts; this draws it. The layer takes no pointer
  // events.
  import { onDestroy } from 'svelte';
  import Geometry from '../Geometry.svelte';
  import type { PageMap } from '../floors';
  import { season } from '../theme';
  import { winterOn } from './calendar';
  import Ground from './Ground.svelte';
  import Landmark from './Landmark.svelte';
  import { paint } from './paint';
  import { homeOf } from './place';
  import { settingFor } from './setting';

  // Injected by the synthetic lab: the robins' clock and chance, and nothing
  // happening that it did not ask for.
  export let clock: () => number = () => performance.now();
  export let random: () => number = Math.random;
  export let lively = true;

  let page: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  $: winter = winterOn($season.day);
  $: setting = settingFor(winter, homeOf($season.seed));
  $: host = (p: PageMap) => setting(p).host;
  // With no ledge to spare for it, the guest has nowhere to be.
  $: guest = (p: PageMap): PageMap => setting(p).guest ?? { ...p, floors: new Map() };

  $: unpaint = paint(winter, $season.day);
  onDestroy(() => unpaint());
</script>

<div class="seasonal-overlay" aria-hidden="true" data-species={winter.species} data-guest={winter.guest ?? undefined}>
  <Geometry floors={page.floors} />
  <Ground {winter} {setting} seed={$season.seed} {lively} bind:page />
  {#if winter.landmark > 0}<Landmark {winter} {setting} />{/if}
  <!-- Each kind of animal is its own download: a day needs one or two of the
       four. Any of them changing, all are placed afresh. -->
  {#key `${winter.species} ${winter.guest}`}
    {#if winter.guest === 'fox'}
      {#await import('../aurora/Foxes.svelte') then { default: Foxes }}<Foxes view={guest} alone />{/await}
    {:else if winter.guest === 'hare'}
      {#await import('../hares/HareTroupe.svelte') then { default: Hares }}<Hares view={guest} alone />{/await}
    {/if}
    {#if winter.species === 'robins'}
      {#await import('../christmas/Robins.svelte') then { default: Robins }}<Robins view={host} {clock} {random} {lively} />{/await}
    {:else if winter.species === 'foxes'}
      {#await import('../aurora/Foxes.svelte') then { default: Foxes }}<Foxes view={host} />{/await}
    {:else if winter.species === 'cupids'}
      {#await import('../valentine/Cupids.svelte') then { default: Cupids }}<Cupids view={host} />{/await}
    {:else}
      {#await import('../hares/HareTroupe.svelte') then { default: Hares }}<Hares view={host} />{/await}
    {/if}
  {/key}
</div>
