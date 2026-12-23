import { expect, test, type Page } from '@playwright/test';
import { watchFrames, type Watched } from './content';
import { arrived, seedRandom } from './seasonal';

// The seaside: chips, a bucket and spade and a 99 on the shelf, drifts of
// sand with shells along the ledges, and herring gulls that strut them,
// eye the cursor and swoop at one left still. What every set keeps
// (palette, inert overlay, counts, content clear, a still scene) is
// seasonal.spec.ts's; this is the seaside's own: the swoop, which is timed,
// so it is cued (`?theme-cue=swoop`: as soon as the cursor stops) and its
// every frame is watched.

const gulls = (page: Page) => page.locator('[data-seaside] [data-gull]');
const modes = (page: Page) => gulls(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-gull')));

test('the gulls stand about the ledges, sand drifted along them with shells', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=seaside');
  await expect.poll(() => gulls(page).count()).toBeGreaterThanOrEqual(2);
  expect(await modes(page)).not.toContain('dive');
  await expect(page.locator('[data-seaside] .sand').first()).toBeAttached();
  await expect(page.locator('[data-seaside] [data-shell]').first()).toBeAttached();
  await expect(page.locator('[data-picture=seaside]')).toBeVisible();
});

test('a gull eyes a cursor left still near it', async ({ page }) => {
  test.setTimeout(60_000);
  await seedRandom(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=seaside');
  const gull = gulls(page).first();
  await expect(gull).toBeVisible();
  const box = (await gull.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 + 120, box.y - 40, { steps: 3 });
  await expect.poll(() => modes(page), { timeout: 10_000 }).toContain('eye');
});

// Leaves the cursor still over the empty stretch of the heading, between its
// subtitle and the box to queue a pull request, resting it somewhere else
// each time no gull sets off for it.
async function temptSwoop(page: Page) {
  const flying = page.locator(['run', 'climb', 'dive', 'pullup', 'cruise', 'flare'].map((m) => `[data-seaside] [data-gull="${m}"]`).join(', '));
  for (const [x, y] of [[740, 60], [660, 50], [780, 40]]) {
    await page.mouse.move(x - 40, y + 20);
    await page.mouse.move(x, y, { steps: 4 });
    const off = await flying.first().waitFor({ state: 'attached', timeout: 2500 }).then(() => true, () => false);
    if (off) return;
  }
}

test('a cursor left still in clear air is swooped at by one gull, through clear air only, and it lands and calls', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Where the gulls have strutted to is up to the frames, and from some
  // places none has a clear way to the cursor, so one only calls at it.
  // Then they are set out again elsewhere.
  const swoopFrom = async ([start, ...others]: number[]): Promise<Watched> => {
    await seedRandom(page, start);
    await page.goto('/?theme=seaside&theme-cue=swoop');
    await expect.poll(() => gulls(page).count()).toBeGreaterThanOrEqual(2);
    await arrived(page);
    await page.waitForTimeout(1000);
    // Every frame until one has swooped and is calling.
    const watching = watchFrames(page, [['[data-seaside] [data-gull]', 'image']], {
      ms: 15_000, until: ['[data-seaside] [data-gull="dive"]', '[data-seaside] [data-gull="call"]'],
    });
    await temptSwoop(page);
    const watched = await watching;
    expect(watched.covered).toEqual([]);
    return watched.done || !others.length ? watched : swoopFrom(others);
  };
  const { seen } = await swoopFrom([7, 22_007, 25_007, 30_007, 35_007]);
  expect(seen).toEqual(expect.arrayContaining(['run', 'climb', 'dive', 'pullup', 'flare', 'touchdown', 'call'].map((m) => `gull ${m}`)));
  // Only one went, and the others watched it.
  expect(seen).toContain('gull eye');
});

test('reduced motion stands every gull still, and no swoop comes', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=seaside&theme-cue=swoop');
  await arrived(page);
  await expect.poll(() => gulls(page).count()).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(500);
  const where = () => gulls(page).evaluateAll((els) => els.map((el) => [el.getAttribute('data-gull'), el.getBoundingClientRect().toJSON()]));
  const before = await where();
  expect(new Set(before.map(([mode]) => mode))).toEqual(new Set(['stand']));
  await page.mouse.move(700, 80);
  await page.mouse.move(740, 60, { steps: 4 });
  await page.waitForTimeout(2500);
  expect(await where()).toEqual(before);
});

