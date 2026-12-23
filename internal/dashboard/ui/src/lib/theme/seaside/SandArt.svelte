<script lang="ts">
  // One ledge's sand and shells, drawn from its left end.
  import { shellPaths, type Beach } from './drifts';
  export let beach: Beach;
</script>

<path class="sand" d={beach.sand} />
<path class="crest" d={beach.crest} />
<path class="grains" d={beach.grains} />
{#each beach.shells as s (s.key)}
  {@const shell = shellPaths(s.kind, s.size)}
  <g data-shell={s.kind} transform="translate({s.x} 0) scale({s.dir} 1)">
    <path class="shell {s.kind}" d={shell.body} />
    <path class="ribs {s.kind}" d={shell.lines} />
  </g>
{/each}

<style>
  .sand { fill: #d8bf8a; }
  .crest { fill: none; stroke: #ecd9a8; stroke-width: .8; stroke-linecap: round; }
  .grains { fill: #b49a66; }
  .shell { stroke-width: .6; stroke-linejoin: round; }
  .ribs { fill: none; stroke-width: .5; stroke-linecap: round; }
  .shell.cockle { fill: #f2e2cc; stroke: #9a7656; }
  .ribs.cockle { stroke: #b8936c; }
  .shell.winkle { fill: #6f5e52; stroke: #3f332b; }
  .ribs.winkle { stroke: #a8968a; }
</style>
