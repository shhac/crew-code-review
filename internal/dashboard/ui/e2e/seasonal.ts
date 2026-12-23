import { expect, type Locator, type Page } from '@playwright/test';
import { coveredContent, watchFrames, type Drawn } from './content';

// The contract every seasonal set with animals keeps, whatever it draws:
// its palette, an overlay nobody can click or hear, enough animals for the
// page, nothing over the content as the page moves under it, and a still
// scene under reduced motion. Each set's own spec keeps only what is its own.

// The fixture pins dashboard.theme to none; this pretends the daemon
// resolved a set, as it would by the calendar or by config.
export async function serveTheme(page: Page, active: string, day = '') {
  await page.route('**/api/config', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    config.theme = active;
    config.theme_day = day;
    await route.fulfill({ response, json: config });
  });
}

export const accentOf = (page: Page) => page.locator('.brand em').evaluate((el) => getComputedStyle(el).color);

export type Width = 1440 | 1024 | 390;
export const WIDTHS: readonly Width[] = [1440, 1024, 390];

export type SeasonalSet = {
  theme: string;
  // It is all one scene that changes with the day, so it is held to the
  // contract on several of them; without one, on the day its set stands for.
  day?: string;
  // The overlay's own attribute, as a selector.
  overlay: string;
  // Left out where the day, and so the accent, moves from year to year.
  accent?: string;
  // Each animal's rig carries `data-<animal>="<mode>"`.
  animal: string;
  // Where the mode is, if not in that (`data-robin` says which robin).
  mode?: string;
  // What an animal's drawing is made of, for coveredContent.
  drawn: string;
  // Ledge decorations that are always there once the page is placed.
  decoration: string;
  // What the set draws besides that, and besides what any day of the year
  // may (LYING), that must keep off the content too (eggs, arrows), as
  // [elements, their drawing].
  parts: readonly (readonly [string, string])[];
  // The fewest animals the overview, history and metrics pages get.
  min: Record<Width, number>;
  // Widths at which the set rightly shows no animals at all (June's wasps
  // live in the rail's air, so none on a phone, where the shelf is hidden);
  // the contract asserts there are none.
  none?: readonly Width[];
  // Where its animals are drawn, when not on the overlay (June's, in the
  // shelf).
  home?: string;
  // The mode every animal shows under reduced motion.
  still: string;
  // How long the page must stay still before its animals are all out.
  settle: number;
  // A test-only cue (`?theme-cue=`) that starts a flight by itself, and a
  // selector, in the animals' home, for something only drawn while it is
  // under way. The seaside's swoop waits for a still cursor, so it has none.
  // back: how many come back at 1024px after the cue's resize mid-flight,
  // where fewer than min[1024] can.
  cue?: { name: string; flying: string; back?: number };
};

// What any day of the year may have on the page's ledges. The bank on a
// card's corner has a check of its own (year.spec.ts): it wraps round the
// corner, so no box describes it.
const LYING: readonly Drawn[] = [
  ['[data-snow]', 'path'], ['.rime', 'path'], ['[data-icicle]', 'path'], ['[data-plant]', 'path, ellipse'],
  ...['flower', 'fern', 'litter'].map((name) => [`[data-${name}]`, 'image'] as const),
];
const WINTER: Pick<SeasonalSet, 'overlay' | 'drawn' | 'settle' | 'parts'> = { overlay: '[data-species]', drawn: 'image:not([visibility="hidden"])', settle: 700, parts: [] };
const ROBINS = { animal: 'robin', mode: 'data-action', still: 'idle', min: { 1440: 2, 1024: 2, 390: 0 } } as const;
const guest = (animal: string) => [`[data-${animal}]`, 'image'] as const;

export const SHELF = '.year-shelf';
export const SETS: readonly SeasonalSet[] = [
  { ...WINTER, ...ROBINS, theme: 'christmas', accent: 'rgb(212, 197, 161)', decoration: '[data-snow]' },
  { ...WINTER, ...ROBINS, theme: 'aurora', day: '01-04', accent: 'rgb(159, 212, 186)', decoration: '[data-snow]', parts: [guest('fox')] },
  { ...WINTER, theme: 'aurora', accent: 'rgb(114, 224, 207)', animal: 'fox', decoration: '.rime', min: { 1440: 2, 1024: 2, 390: 2 }, still: 'asleep' },
  { ...WINTER, ...ROBINS, theme: 'valentine', day: '02-03', accent: 'rgb(185, 180, 194)', decoration: '[data-flower]', parts: [guest('fox')] },
  {
    // The hedgehogs come out of the woodpile one by one once the page is still.
    // Where the home has no room to walk (metrics at 1024 and narrower) they
    // only peek from the pile, one at a time.
    theme: 'bonfire', overlay: '[data-bonfire]', accent: 'rgb(244, 194, 91)',
    animal: 'hedgehog', drawn: 'image', decoration: '[data-woodpile]', parts: [], min: { 1440: 2, 1024: 1, 390: 1 }, still: 'sniff', settle: 5000,
  },
  {
    // On a phone the cards fill the width, so the cupids' only open air is
    // the heading band beside the page's title, and how many fit there is up
    // to how wide the font sets the title: beside "Review history" Linux's
    // DejaVu Sans leaves room for one, macOS's system font usually for two.
    ...WINTER, theme: 'valentine', accent: 'rgb(244, 143, 184)',
    animal: 'cupid', drawn: 'image, path', decoration: '[data-litter]',
    parts: [['[data-arrow] path', 'path'], ['[data-heart]', 'path']],
    min: { 1440: 2, 1024: 2, 390: 1 }, still: 'hover',
  },
  { ...WINTER, ...ROBINS, theme: 'valentine', day: '02-18', accent: 'rgb(239, 147, 166)', decoration: '[data-flower]', parts: [guest('hare')] },
  { ...WINTER, theme: 'valentine', day: '02-26', accent: 'rgb(226, 157, 118)', animal: 'hare', decoration: '[data-plant]', min: { 1440: 2, 1024: 2, 390: 2 }, still: 'sit' },
  { ...WINTER, theme: 'hares', accent: 'rgb(223, 160, 106)', animal: 'hare', decoration: '[data-plant]', min: { 1440: 2, 1024: 2, 390: 2 }, still: 'sit' },
  {
    theme: 'easter', overlay: '[data-easter]',
    animal: 'rabbit', drawn: 'image', decoration: 'g[data-egg]', parts: [['g[data-egg]', 'image']],
    min: { 1440: 2, 1024: 2, 390: 2 }, still: 'sit', settle: 400,
  },
  {
    // Each bee is on a bluebell clump or the shelf, never a moss rim. On a
    // phone the shelf is hidden and the stacked cards are too close for
    // clumps, so the metrics page has one flower with room for a bee.
    theme: 'bluebells', overlay: '[data-bluebells]', accent: 'rgb(155, 156, 244)',
    animal: 'bee', drawn: 'image, [data-stroke]', decoration: '[data-moss]',
    parts: [['[data-moss]', 'path'], ['[data-clump]', 'image'], ['[data-cushion]', 'image']],
    min: { 1440: 2, 1024: 2, 390: 1 }, still: 'perch', settle: 400, cue: { name: 'bonk', flying: '[data-bee="bonk"]' },
  },
  {
    // The wasps circle the cake in the rail's air, so they are the shelf's,
    // and there are none on a phone, where the shelf is hidden. The bunting
    // is the overlay's, hung in the gaps between ledges.
    theme: 'fete', overlay: '[data-fete]', home: SHELF, accent: 'rgb(232, 112, 159)',
    animal: 'wasp', drawn: 'image, [data-stroke]', decoration: '[data-bunting]', parts: [['[data-bunting] path', 'path']],
    min: { 1440: 2, 1024: 2, 390: 0 }, none: [390], still: 'rest', settle: 400, cue: { name: 'land', flying: '[data-wasp="inspect"]' },
  },
  {
    // The pigeons stand only where they could fly away from (the first row
    // of cards on these pages); the hawk and the ball come and go, so their
    // drawings are checked as parts whenever they are out.
    theme: 'wimbledon', overlay: '[data-wimbledon]', accent: 'rgb(221, 232, 90)',
    animal: 'pigeon', drawn: 'image', decoration: '[data-lines]',
    parts: [['[data-hawk]', 'image'], ['[data-ball]', 'circle'], ['[data-chalk]', 'circle']],
    min: { 1440: 2, 1024: 2, 390: 2 }, still: 'stand', settle: 400, cue: { name: 'sweep', flying: '[data-hawk]' },
  },
  {
    theme: 'seaside', overlay: '[data-seaside]', accent: 'rgb(79, 143, 232)',
    animal: 'gull', drawn: 'image', decoration: '.sand', parts: [['[data-shell]', 'path']],
    min: { 1440: 2, 1024: 2, 390: 2 }, still: 'stand', settle: 400,
  },
  {
    // The crows feed where they can get away; drawn is every picture still
    // seen (a wing's hidden side lies under its seen one). After the scatter
    // one comes back at 1024: the queue's only way in there is a skim along
    // the first row's band from the right edge, the scout lands farthest
    // from the scarecrow at its right end, and every other way in passes it
    // standing, until it wanders off or leaves on its own.
    theme: 'harvest', overlay: '[data-harvest]', accent: 'rgb(195, 155, 224)',
    animal: 'crow', drawn: 'image:not([visibility="hidden"])', decoration: '[data-chaff]', parts: [['[data-chaff]', 'path']],
    min: { 1440: 2, 1024: 2, 390: 1 }, still: 'scan', settle: 400, cue: { name: 'scatter', flying: '[data-crow="depart"]', back: 1 },
  },
];

const CROWS = SETS[SETS.length - 1];
// Days between two sets, with something of both.
export const DAYS: readonly SeasonalSet[] = [
  { ...CROWS, theme: 'harvest', day: '09-04', accent: undefined, parts: [...CROWS.parts, ['[data-gull]', 'image'], ['[data-shell]', 'path']], cue: undefined },
  { ...CROWS, theme: 'halloween', day: '10-08', accent: undefined, cue: undefined },
];

export const titleOf = (set: SeasonalSet) => [set.theme, set.day].filter(Boolean).join(' ');
export const queryOf = (set: SeasonalSet) => (set.day ? `theme-day=${set.day}` : `theme=${set.theme}`);
const modeAttribute = (set: SeasonalSet) => set.mode ?? `data-${set.animal}`;

export const ROUTES = ['/', '/history', '/metrics', '/leaderboard', '/config', '/prompt', '/logs'];

// Where a set is known to cover content today, by its animals or by its
// other parts. Each is a bug to fix: its check runs as an expected failure,
// so it says when the bug is gone, and the contract holds everywhere else.
export type Known = { theme: string; width: Width; route: string; what: Covers; bug: string };
const KNOWN: readonly Known[] = [];
export const knownAt = (theme: string, width: Width, what: Known['what']) => KNOWN.filter((k) => k.theme === theme && k.width === width && k.what === what);

// A repeatable Math.random, so where the animals are placed, and so any
// failure, is the same every run. Another start places them elsewhere, from
// the next load on.
export async function seedRandom(page: Page, start = 7) {
  await page.addInitScript((n) => {
    const state = { n };
    Math.random = () => {
      state.n = (state.n * 1664525 + 1013904223) % 4294967296;
      return state.n / 4294967296;
    };
  }, start);
}
// The pages every width keeps room on for the set's fewest animals.
export const ROOMY = ['/', '/history', '/metrics'];

export const animals = (page: Page, set: SeasonalSet) => page.locator(`${set.home ?? set.overlay} [data-${set.animal}]`);
// Those on the page rather than away from it.
export const present = (page: Page, set: SeasonalSet) => page.locator(`${set.home ?? set.overlay} [data-${set.animal}]:not([data-${set.animal}="away"])`);

// Waits for a freshly loaded page to finish arriving: the nav's last link
// (the config adds one, which moves the rail and so the ledges) and the
// route's first data, which lays the page out again (a queue that arrives
// replaces "empty"). Under load that data lands well after the nav, so a
// scene taken on the nav alone was taken on a page about to move. Every
// route reports its first load through the rail's feed, which says
// "syncing" until then.
export async function arrived(page: Page) {
  await expect(page.locator('.rail nav a')).toHaveCount(7);
  await expect(page.locator('.rail .feed small')).not.toHaveText('syncing');
}

// Waits for the page to arrive, then for the animals to be placed.
export async function settled(page: Page, set: SeasonalSet) {
  await arrived(page);
  await page.waitForTimeout(set.settle);
}

// A drawing resting on a ledge that is also the top edge of a control (the
// config page's tabs) touches it by less than a pixel where it anti-aliases;
// that is not covering it.
const SLACK = 1;

// What the set's animals, or its other parts (plants, petals, eggs,
// arrows), cover right now; both at once in one look at the page.
export type Covers = 'animals' | 'parts';
export const COVERS: readonly Covers[] = ['animals', 'parts'];
const drawnBy = (set: SeasonalSet, what: readonly Covers[]): Drawn[] => {
  const drawn: Record<Covers, readonly Drawn[]> = {
    animals: [[`${set.home ?? set.overlay} [data-${set.animal}]`, set.drawn]],
    parts: [...LYING, ...set.parts].map(([els, of]) => [`.seasonal-overlay ${els}`, of] as const),
  };
  return what.flatMap((w) => drawn[w]);
};
export const coveredBy = (page: Page, set: SeasonalSet, what: readonly Covers[]) => coveredContent(page, drawnBy(set, what), SLACK);
// The same, every frame for `ms`.
export const framesCoveredBy = (page: Page, set: SeasonalSet, what: readonly Covers[], ms: number) => watchFrames(page, drawnBy(set, what), { ms, slack: SLACK });

// How long the ledges take to catch up with the page once it has settled.
// On a phone the rail stacks above main and grows as the config and the feed
// arrive; that used to wait for the once-a-second remeasure, and this was
// 1.5s, but the layout watches the rail's box now (phone-rail.spec.ts), so a
// few frames do. The contract is about the page at rest, so it looks after.
export const CATCH_UP = 300;

// Looks at a page a few times over a couple of seconds, so moves in
// progress are caught too, returning everything ever covered.
export async function watchCovered(page: Page, look: () => Promise<string[]>, times = 3) {
  const seen = new Set<string>();
  for (let i = 0; i < times; i++) {
    if (i) await page.waitForTimeout(700);
    for (const c of await look()) seen.add(c);
  }
  return [...seen];
}

// Elements in the overlay or shelf that would catch a pointer. evaluateAll
// finds the elements and then runs on them, so one drawn only for a moment
// (a blink's lid) can be gone by then, and a removed element has no
// computed style at all; it catches nothing.
export function catching(page: Page, set: SeasonalSet) {
  const scope = `${set.overlay}, ${set.overlay} *, ${SHELF}, ${SHELF} *`;
  return page.locator(scope).evaluateAll((els) =>
    els.filter((el) => el.isConnected && getComputedStyle(el).pointerEvents !== 'none').map((el) => el.tagName + '.' + el.getAttribute('class')),
  );
}

// Whether a click at the element's centre lands on the decoration rather
// than the page beneath it.
export function landsOnDecoration(target: Locator, set: SeasonalSet) {
  return target.evaluate((el, within) => {
    const r = el.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(within);
  }, `${set.overlay}, ${SHELF}`);
}

export const decorations = (page: Page, set: SeasonalSet) => page.locator(`.seasonal-overlay ${set.decoration}`);

// What an unmoving scene looks like: each animal's mode, pose, box and
// drawing, and the drawing of its always-there decoration.
export async function sceneOf(page: Page, set: SeasonalSet) {
  return {
    animals: await animals(page, set).evaluateAll((els, mode) =>
      els.map((el) => [el.getAttribute(mode), el.getAttribute('data-pose'), el.getBoundingClientRect().toJSON(), el.innerHTML]), modeAttribute(set)),
    decoration: await decorations(page, set).evaluateAll((els) => els.slice(0, 20).map((el) => el.outerHTML)),
  };
}

export const modesOf = (page: Page, set: SeasonalSet) =>
  animals(page, set).evaluateAll((els, mode) => [...new Set(els.map((el) => el.getAttribute(mode)))], modeAttribute(set));
