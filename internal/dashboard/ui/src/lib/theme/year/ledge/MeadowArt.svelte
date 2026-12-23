<script lang="ts">
  // One ledge's grass and shoots, leaning as they do at now. left is the
  // ledge's place on the page, which a gust running along it needs.
  import { bladePath, BUD_TOP, leanOf, type Meadow } from './grass';

  export let meadow: Meadow;
  export let left: number;
  export let now: number;
  export let reduced: boolean;

  // Two greens for the grass, two blue-greens for the shoots, so the blades
  // of a tuft read as separate.
  const green = (shoot: boolean, tone: number) => (shoot ? (tone < 0.5 ? '#4f8a52' : '#62a065') : tone < 0.5 ? '#6fa83c' : '#8cc152');
</script>

{#each meadow as p (p.key)}
  <g data-plant={p.kind} transform="translate({p.x} 0) rotate({reduced ? 0 : leanOf(p, left + p.x, now).toFixed(1)})">
    {#each p.blades as b}<path d={bladePath(b)} fill={green(p.kind === 'shoot', b.tone)} />{/each}
    {#if p.bud}
      <path class="stalk" d="M0 0V{-BUD_TOP + 2}" />
      <ellipse class="bud" cx="0" cy={-BUD_TOP + 1.6} rx=".9" ry="1.6" />
    {/if}
  </g>
{/each}

<style>
  .stalk { stroke: #4f8a52; stroke-width: .8; fill: none; }
  .bud { fill: #d9cf5a; }
</style>
