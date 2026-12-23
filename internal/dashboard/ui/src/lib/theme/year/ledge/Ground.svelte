<script lang="ts">
  // The year along the page's own ledges: snow in lumps, frost and icicles,
  // flowers through what is left of them, grass, and what falls on it all. A
  // cursor brushes the snow off, snaps the icicles, sets the flowers nodding
  // and the leaves flying.
  import { onMount } from 'svelte';
  import { catchLight } from './frost';
  import { wipeSnow } from './wipe';
  import { inView, type Ledge, type PageMap } from '../../floors';
  import { ledgeScene } from '../../layout';
  import { clamp } from '../../math';
  import type { Point, Segment } from '../../pointer';
  import { between } from '../../seed';
  import type { Year } from '../calendar';
  import { feet } from '../feet';
  import Flecks from '../Flecks.svelte';
  import { BARE, brushGround, hangIcicles, kicked, layGround, roomAt, signatureOf, slumpAt, stirring, type Banked, type Ground } from './ground';
  import { dripping, dropAt, falling, regrown, shatters, snap, spike, type Icicle, type Snapped } from './icicles';
  import { bankedBy } from '../landmark';
  import LedgeArt from './LedgeArt.svelte';
  import { breathe } from './litter';
  import { sceneryOf, seedOf } from '../place';
  import { addFlecks, allSpent, burst, ICE, type Fleck } from '../puffs';
  import type { SettingOf } from '../setting';

  export let year: Year;
  // The installation's seed. Which of its pages this is comes from the
  // address, read as each is laid out.
  export let seed: number;
  // Where the drift is, which the snow is banked against.
  export let setting: SettingOf;

  // Whether snow gives way, and leaves are blown about, by themselves now
  // and then.
  export let lively = true;
  // The page as last measured, for whoever else draws from it.
  export let page: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };

  const NONE: readonly number[] = [];
  // Slow things (a breeze, a glint, snow drifting back) are drawn this often.
  const SLOW = 66;
  // A flick over snow throws up a puff at most this often.
  const PUFF_EVERY = 70;
  const FORGET = 20000;

  let floors: ReadonlyMap<number, Ledge> = new Map();
  let ids: ReadonlyMap<number, number> = new Map();
  let ground: Ground = BARE;
  let icicles: Icicle[] = [];
  let snapped: Snapped = new Map();
  let breaking: { ice: Icicle; at: number }[] = [];
  let flecks: Fleck[] = [];
  let slow = 0;
  // Every frame, but only while something quick is going on.
  let quick = 0;
  let reduced = false;

  $: standing = new Map([...$feet].flatMap(([id, xs]) => { const seeded = ids.get(id); return seeded === undefined ? [] : [[seeded, xs] as const]; }));
  $: drips = reduced ? [] : dripping(icicles, year.drip);

  // Laid out again only when something it is laid out from has changed.
  let laid = '';
  function lay() {
    const place = seedOf(seed, location.pathname);
    const scenery = sceneryOf(page, place);
    floors = scenery.floors;
    ids = scenery.ids;
    icicles = hangIcicles(floors, page, year.icicles);
    const mark = setting(page).landmark;
    const signature = `${year.day} ${place} ${mark && `${mark.floor} ${mark.side} ${mark.scale}`} ${signatureOf(floors, page.obstacles)}`;
    if (signature === laid) return;
    laid = signature;
    const under = mark && page.floors.get(mark.floor);
    const banked: Banked = new Map(mark && under && year.drift > 0 ? [[ids.get(mark.floor) ?? mark.floor, bankedBy(mark, under, year.drift)]] : []);
    ground = layGround(floors, page.obstacles, year, ground, banked);
  }
  // Another day, or another page, under the same measurement.
  $: if (page.width && (year || seed)) lay();

  const throwUp = (floor: number, at: Point, count: number, now: number, push = 0) => {
    const f = floors.get(floor);
    if (f) flecks = addFlecks(flecks, burst(at, roomAt(f, page, at.x), count, now, Math.random, { push }), now);
  };

  function shatter(now: number) {
    const due = breaking.filter((b) => b.at <= now);
    if (!due.length) return;
    breaking = breaking.filter((b) => b.at > now);
    due.forEach(({ ice }) => {
      const f = floors.get(ice.floor);
      if (f) flecks = addFlecks(flecks, burst({ x: f.left + ice.x, y: f.base + ice.falls }, ice.falls - ice.length, 5, now, Math.random, { colour: ICE }), now);
    });
  }

  function breakOff(stroke: Segment) {
    const { snapped: now, broke } = snap(icicles, floors, snapped, stroke);
    if (!broke.length) return;
    snapped = new Map([...now].filter(([, at]) => stroke.at - at < FORGET));
    breaking = [...breaking, ...broke.flatMap((ice) => { const at = shatters(ice, stroke.at); return at === null ? [] : [{ ice, at }]; })];
  }

  // The ledges a stroke comes near: most come near none, and cost nothing.
  const NEAR = 50;
  const nearby = ({ from, to }: Segment) => new Map([...floors].filter(([, f]) => f.y > Math.min(from.y, to.y) - NEAR && f.y < Math.max(from.y, to.y) + NEAR));

  onMount(() => {
    let puffedAt = -Infinity;
    // The first soon enough to be seen by someone only looking in.
    let slumps = performance.now() + between(Math.random, 1800, 3500);
    const slump = (now: number) => {
      if (!lively || now < slumps) return;
      slumps = now + between(Math.random, 9000, 18000);
      ground = { ...ground, litter: breathe(ground.litter, floors, page.obstacles, (f) => inView(f, page), now, Math.random) };
      const spot = slumpAt(ground.snow, floors, page, Math.random);
      if (!spot) return;
      ground = { ...ground, snow: wipeSnow(ground.snow, floors, { from: spot.at, to: spot.at, at: now }) };
      throwUp(spot.floor, spot.at, 9, now);
    };
    return ledgeScene({
      motion(still) {
        reduced = still;
        laid = ''; ground = BARE; snapped = new Map(); breaking = []; flecks = [];
      },
      measured(measured) { page = measured; },
      frame(time, step) {
        const tick = Math.floor(time / SLOW) * SLOW;
        if (slow !== tick) slow = tick;
        if (!step) return;
        slump(time);
        shatter(time);
        const busy = flecks.length || breaking.length || drips.length || [...snapped.values()].some((at) => time - at < FORGET)
          || stirring(ground, time);
        if (busy) quick = time;
        if (flecks.length && allSpent(flecks, time)) flecks = [];
      },
      stroke(segment: Segment) {
        breakOff(segment);
        const near = nearby(segment);
        if (!near.size) return;
        const kick = kicked(ground.snow, near, segment);
        if (kick && segment.at - puffedAt > PUFF_EVERY) {
          puffedAt = segment.at;
          throwUp(kick.floor, kick.at, 4, segment.at, clamp((segment.to.x - segment.from.x) * 4, -40, 40));
        }
        ground = brushGround(ground, near, page.obstacles, segment);
        if (ground.rime.size) ground = { ...ground, rime: catchLight(ground.rime, near, segment) };
      },
    });
  });

</script>

<svg width="100%" height="100%" data-ground>
  <defs>
    <linearGradient id="year-ice" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eaf6fb" stop-opacity=".95" /><stop offset=".5" stop-color="#a9d3e6" stop-opacity=".7" /><stop offset="1" stop-color="#e2f4fc" stop-opacity=".9" />
    </linearGradient>
    <linearGradient id="year-snow" gradientUnits="userSpaceOnUse" x1="0" y1="-12" x2="0" y2="0">
      <stop offset="0" stop-color="#fff" /><stop offset=".5" stop-color="#eaf2fb" /><stop offset="1" stop-color="#a5bfe0" />
    </linearGradient>
  </defs>
  {#each [...floors] as [id, f] (id)}
    <g transform="translate({f.left} {f.y})">
      <LedgeArt {id} ledge={f} {ground} {year} feet={standing.get(id) ?? NONE} {slow} {quick} {reduced} />
    </g>
  {/each}
  {#each icicles as ice (ice.key)}
    {@const f = floors.get(ice.floor)}
    {#if f}
      {@const at = snapped.get(ice.key)}
      <g transform="translate({f.left + ice.x} {f.base})">
        <path data-icicle d={spike(ice)} fill="url(#year-ice)" transform={at === undefined ? null : `scale(1 ${regrown(at, quick)})`} />
        {#if at !== undefined}
          {@const piece = falling(ice, at, quick)}
          {#if piece}<path d={spike(ice)} fill="url(#year-ice)" transform="translate(0 {piece.drop})" opacity={piece.opacity} />{/if}
        {/if}
      </g>
    {/if}
  {/each}
  {#each drips as ice (ice.key)}
    {@const f = floors.get(ice.floor)}
    {@const drop = snapped.has(ice.key) ? null : dropAt(ice, quick)}
    {#if f && drop}<circle class="drop" cx={f.left + ice.x} cy={f.base + drop.y} r={drop.r} opacity={drop.opacity} />{/if}
  {/each}
  <Flecks {flecks} now={quick} />
</svg>

<style>
  svg { position: absolute; inset: 0; }
  .drop { fill: #a9c0ca; }
</style>
