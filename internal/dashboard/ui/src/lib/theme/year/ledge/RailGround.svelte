<script lang="ts">
  // What each season lays along the page's ledges, on the rail's own. The
  // page's is drawn with its animals (parts.ts); there are none here.
  import type { Ledge } from '../../floors';
  import type { Year } from '../calendar';

  export let id: number;
  export let ledge: Ledge;
  export let year: Year;

  $: ledges = new Map([[id, ledge]]);
</script>

{#if year.moss > 0}
  {#await Promise.all([import('../../bluebells/moss'), import('../../bluebells/MossArt.svelte')]) then [{ growMoss }, { default: MossArt }]}
    {@const moss = growMoss(ledges, [], year.moss).get(id)}
    {#if moss}<MossArt {id} moss={{ ...moss, clumps: [], cushions: [] }} amount={year.moss} />{/if}
  {/await}
{/if}
{#if year.sand > 0}
  {#await Promise.all([import('../../seaside/drifts'), import('../../seaside/SandArt.svelte')]) then [{ reconcileBeaches }, { default: SandArt }]}
    {@const beach = reconcileBeaches(ledges, [], year.sand).get(id)}
    {#if beach}<SandArt {beach} />{/if}
  {/await}
{/if}
{#if year.straw > 0}
  {#await Promise.all([import('../../harvest/chaff'), import('../../harvest/ChaffArt.svelte')]) then [{ reconcileChaff }, { default: ChaffArt }]}
    {@const chaff = reconcileChaff(ledges, [], undefined, year.straw).get(id)}
    {#if chaff}<ChaffArt {chaff} now={0} reduced />{/if}
  {/await}
{/if}
{#if year.chalk > 0}
  {#await Promise.all([import('../../wimbledon/lines'), import('../../wimbledon/LinesArt.svelte')]) then [{ chalkLines }, { default: LinesArt }]}
    {@const lines = chalkLines(ledges, []).get(id)}
    {#if lines?.length}<g opacity={year.chalk}><LinesArt {lines} /></g>{/if}
  {/await}
{/if}
