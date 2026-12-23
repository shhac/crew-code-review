import { expect, test } from '@playwright/test';
import {
  CATCH_UP, COVERS, DAYS, ROOMY, ROUTES, SETS, SHELF, WIDTHS, accentOf, animals, catching, coveredBy, decorations, framesCoveredBy, knownAt, landsOnDecoration,
  modesOf, present, queryOf, sceneOf, seedRandom, serveTheme, settled, titleOf, watchCovered, type Width,
} from './seasonal';

// The overlay contract, run for every seasonal set with animals (see
// seasonal.ts). Each set's own spec covers only its own behaviour.

for (const set of [...SETS, ...DAYS]) {
  test.describe(titleOf(set), () => {
    test('the daemon-resolved set decorates the page and takes its palette', async ({ page }) => {
      await serveTheme(page, set.theme, set.day);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      await expect(page.locator(set.overlay)).toBeAttached();
      await expect(page.locator(SHELF)).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-day', set.day ?? /^\d\d-\d\d$/);
      if (set.accent) expect(await accentOf(page)).toBe(set.accent);
      await expect(decorations(page, set).first()).toBeAttached();
    });

    test('nothing takes pointer events, it all sits below dialogs, and it is hidden from assistive tech', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/?${queryOf(set)}`);
      const animal = animals(page, set).first();
      // Out and drawn, so its drawing is checked too.
      await expect(animal).toBeVisible({ timeout: 20_000 });
      expect(await catching(page, set)).toEqual([]);
      expect(await landsOnDecoration(animal, set)).toBe(false);
      // The modal sits at 50.
      expect(Number(await page.locator(set.overlay).evaluate((el) => getComputedStyle(el).zIndex))).toBeLessThan(50);
      await expect(page.locator(set.overlay)).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator(SHELF)).toHaveAttribute('aria-hidden', 'true');
    });

    for (const width of WIDTHS) {
      // One load of each page checks everything the contract asks of it at
      // this width: a page load and its settling are most of the time.
      test(`at ${width}px nothing it draws covers text, controls or charts on any page, the roomy pages get at least ${set.min[width]} animals, and the shelf shows only beside a rail`, async ({ page }) => {
        // Each route is looked at several times; measuring every text range
        // is slow.
        test.setTimeout(300_000);
        await seedRandom(page);
        await page.setViewportSize({ width, height: 900 });
        for (const route of ROUTES) {
          await page.goto(`${route}?${queryOf(set)}`);
          await expect(page.locator(set.overlay)).toBeAttached();
          if (ROOMY.includes(route)) {
            await expect(page.locator(SHELF)).toBeVisible({ visible: width !== 390 });
            await expect.poll(() => animals(page, set).count(), { message: route, timeout: 20_000 }).toBeGreaterThanOrEqual(set.min[width]);
            if (set.none?.includes(width)) {
              await settled(page, set);
              expect(await animals(page, set).count(), `${route}: none at ${width}px`).toBe(0);
            }
          }
          const looks = COVERS.filter((what) => !knownAt(set.theme, width, what).some((k) => k.route === route));
          if (!looks.length) continue;
          await settled(page, set);
          await page.waitForTimeout(CATCH_UP);
          expect(await watchCovered(page, () => coveredBy(page, set, looks)), route).toEqual([]);
        }
      });

      for (const what of COVERS) {
        for (const k of knownAt(set.theme, width, what)) {
          test(`at ${width}px on ${k.route} its ${what} cover content (known bug: ${k.bug})`, async ({ page }) => {
            test.fail();
            test.setTimeout(60_000);
            await seedRandom(page);
            await page.setViewportSize({ width, height: 900 });
            await page.goto(`${k.route}?${queryOf(set)}`);
            await settled(page, set);
            await page.waitForTimeout(CATCH_UP);
            // Watched for longer, so a bug that shows only in some moments
            // (a sniff) is seen every run.
            expect(await watchCovered(page, () => coveredBy(page, set, [what]), 12)).toEqual([]);
          });
        }
      }
    }

    test('reduced motion shows a still scene that a cursor cannot wake', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/?${queryOf(set)}`);
      await expect.poll(() => animals(page, set).count()).toBeGreaterThanOrEqual(set.min[1440]);
      await settled(page, set);
      const before = await sceneOf(page, set);
      expect(await modesOf(page, set)).toEqual([set.still]);
      const box = (await animals(page, set).first().boundingBox())!;
      await page.mouse.move(box.x - 60, box.y, { steps: 2 });
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
      await page.waitForTimeout(2500);
      expect(await sceneOf(page, set)).toEqual(before);
    });

    test('reduced motion switched on mid-visit stills the scene', async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/?${queryOf(set)}`);
      await expect.poll(() => animals(page, set).count(), { timeout: 20_000 }).toBeGreaterThanOrEqual(set.min[1440]);
      await settled(page, set);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => modesOf(page, set)).toEqual([set.still]);
      await page.waitForTimeout(500);
      const before = await sceneOf(page, set);
      await page.waitForTimeout(2500);
      expect(await sceneOf(page, set)).toEqual(before);
    });

    test('client-side navigation and a resize mid-run leave the content clear, with the fewest animals each page gets', async ({ page }) => {
      test.setTimeout(120_000);
      await seedRandom(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/?${queryOf(set)}`);
      await expect.poll(() => animals(page, set).count(), { timeout: 20_000 }).toBeGreaterThanOrEqual(set.min[1440]);
      // Each step, and the width and page it leaves the visit on.
      const steps: { name: string; go: () => Promise<unknown>; width: Width; route: string }[] = [
        { name: 'to history', go: () => page.getByRole('link', { name: 'History', exact: true }).click(), width: 1440, route: '/history' },
        { name: 'to 1024px', go: () => page.setViewportSize({ width: 1024, height: 800 }), width: 1024, route: '/history' },
        { name: 'to metrics', go: () => page.getByRole('link', { name: 'Metrics', exact: true }).click(), width: 1024, route: '/metrics' },
        { name: 'to a phone', go: () => page.setViewportSize({ width: 390, height: 900 }), width: 390, route: '/metrics' },
        { name: 'back to the queue', go: () => page.getByRole('link', { name: 'Queue', exact: true }).click(), width: 390, route: '/' },
      ];
      // Every page in the visit is a roomy one.
      for (const step of steps) {
        await step.go();
        await expect.poll(() => animals(page, set).count(), { message: step.name, timeout: 20_000 }).toBeGreaterThanOrEqual(set.min[step.width]);
        await page.waitForTimeout(Math.max(set.settle, CATCH_UP));
        if (set.none?.includes(step.width)) expect(await animals(page, set).count(), `${step.name}: none at ${step.width}px`).toBe(0);
        const looks = COVERS.filter((what) => !knownAt(set.theme, step.width, what).some((k) => k.route === step.route));
        const look = () => coveredBy(page, set, looks);
        expect(await watchCovered(page, look), step.name).toEqual([]);
      }
    });

    const { cue } = set;
    if (cue) {
      test('a resize to 1024px mid-flight keeps the content clear every frame, and the animals come back', async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/?${queryOf(set)}&theme-cue=${cue.name}`);
        // Looked for every frame: what shows a flight under way can be drawn
        // for less than half a second (May's last dash at the wall), which an
        // assertion's polls, half a second apart and slower under load, can
        // step over, and the cue comes only once.
        await page.waitForFunction((flying) => !!document.querySelector(flying), `${set.home ?? set.overlay} ${cue.flying}`, { polling: 'raf', timeout: 20_000 });
        await page.setViewportSize({ width: 1024, height: 800 });
        const looks = COVERS.filter((what) => !knownAt(set.theme, 1024, what).some((k) => k.route === '/'));
        expect((await framesCoveredBy(page, set, looks, 4000)).covered).toEqual([]);
        await expect.poll(() => present(page, set).count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(cue.back ?? set.min[1024]);
      });
    }
  });
}
