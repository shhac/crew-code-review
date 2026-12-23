import { expect, test } from '@playwright/test';
import { arrived } from './seasonal';

// January: the northern lights in the rail's sky, and frost plus
// sleeping Arctic foxes on the page's ledges. What
// every set keeps (palette, inert overlay, counts, content clear, a still
// scene) is seasonal.spec.ts's; this is the aurora's own. The foxes' longer
// behaviours (changing ledge, the pounce, keeping apart) are timed and
// random, and how their legs and heads move is drawing, so those are
// covered by the model's and the rig's unit tests and the lab instead.

test('the foxes start the night curled up asleep but for one, sat looking about', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.95; });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=aurora');
  await expect.poll(() => page.locator('[data-fox]').count()).toBeGreaterThanOrEqual(2);
  await expect(page.locator('[data-fox="asleep"]').first()).toBeAttached();
  await expect(page.locator('[data-fox]:not([data-fox="asleep"])')).toHaveCount(1);
});

test('the fox twitches an ear at a passing cursor, and wakes when it lingers', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { Math.random = () => 0.3; });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=aurora');
  const fox = page.locator('[data-fox][data-id="0"]');
  await expect(fox).toHaveAttribute('data-fox', 'asleep');
  const box = (await fox.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x + 200, y + 60);
  await page.mouse.move(x + 90, y, { steps: 3 });
  await expect(fox).toHaveAttribute('data-pose', 'alert');
  await expect(fox).toHaveAttribute('data-pose', 'curled');
  // It waits its turn: another is up first, and only one ever is.
  await page.mouse.move(x + 30, y, { steps: 2 });
  await expect(fox).not.toHaveAttribute('data-fox', 'asleep', { timeout: 60_000 });
});

test('the aurora stays inside the rail, between the nav and the card at its foot', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=aurora&theme-time=00:00');
  const lights = page.locator('.year-shelf [data-aurora]');
  // Polled: the viewer chip fills in after the page loads and lifts the
  // shelf, and the sky is remeasured on the next frame.
  await expect.poll(() => lights.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const rail = document.querySelector('.rail')!.getBoundingClientRect();
    const nav = document.querySelector('.rail nav')!.getBoundingClientRect();
    const foot = document.querySelector('.rail-foot')!.getBoundingClientRect();
    return { left: r.left >= rail.left, right: r.right <= rail.right, belowNav: r.top > nav.bottom, overFoot: r.bottom < foot.top };
  })).toEqual({ left: true, right: true, belowNav: true, overFoot: true });
});

test('reduced motion stills the sky and the frost', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?theme=aurora&theme-time=00:00');
  const lights = page.locator('.year-shelf [data-aurora]');
  // The nav gains a link once the config arrives, which moves the sky, and
  // the page's data lays it out again; a still scene is redrawn for each,
  // so it is compared once both have arrived.
  await arrived(page);
  await page.waitForTimeout(500);
  const sky = () => lights.evaluate((el) => (el instanceof HTMLCanvasElement ? el.toDataURL() : ''));
  const before = await sky();
  expect(before.length).toBeGreaterThan(1000);
  expect(await page.locator('.year-shelf .star').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('[data-ground] .glint')).toHaveCount(0);
  await page.waitForTimeout(2500);
  expect(await sky()).toEqual(before);
});

test('a phone draws no sky at all', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/metrics?theme=aurora');
  await expect(page.locator('[data-species]')).toBeAttached();
  await expect(page.locator('.year-shelf .sky')).toHaveCount(0);
});
