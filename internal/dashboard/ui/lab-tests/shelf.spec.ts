import { expect, test } from '@playwright/test';

test('the decorated tree stands on the foot card, its lights twinkle, and clicks go through it', async ({ page }) => {
  const api: string[] = [];
  await page.route('**/api/**', route => { api.push(route.request().url()); return route.abort(); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab/scene.html?theme=christmas&clock=manual');
  const shelf = page.locator('.year-shelf');
  await expect(shelf.locator('.tree img')).toBeVisible();
  const card = (await shelf.locator('.card').boundingBox())!;
  const tree = (await shelf.locator('.tree').boundingBox())!;
  expect(Math.abs(tree.y + tree.height - card.y)).toBeLessThan(5);
  await expect(shelf.locator('button, a, input, [tabindex]')).toHaveCount(0);
  const lights = shelf.locator('.fairy-light');
  await expect(lights).toHaveCount(10);
  const timings = await lights.evaluateAll(els => els.map(el => {
    const effect = el.getAnimations()[0].effect;
    if (!(effect instanceof KeyframeEffect)) throw new Error('expected a keyframe animation');
    return { pointer: getComputedStyle(el).pointerEvents,
      frames: effect.getKeyframes().map(frame => Object.keys(frame).filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))) };
  }));
  for (const timing of timings) {
    expect(timing.pointer).toBe('none');
    expect(timing.frames.every(keys => keys.length === 1 && keys[0] === 'opacity')).toBe(true);
  }
  // An underlying synthetic target, behind the actual production shelf.
  await shelf.evaluate(el => {
    const button = document.createElement('button');
    button.id = 'shelf-click-target';
    button.textContent = '0';
    button.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:auto';
    button.onclick = () => { button.textContent = String(Number(button.textContent) + 1); };
    el.append(button);
    el.style.isolation = 'isolate';
  });
  const points = await lights.evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; }));
  for (const [x, y] of points) await page.mouse.click(x, y);
  await expect(page.locator('#shelf-click-target')).toHaveText('10');
  await page.locator('#shelf-click-target').evaluate(el => el.remove());
  await page.mouse.move(900, 800);
  for (const reducedMotion of ['reduce', 'no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    const styles = await lights.evaluateAll(els => els.map(el => ({ animation: getComputedStyle(el).animationName, opacity: getComputedStyle(el).opacity })));
    for (const style of styles) {
      if (reducedMotion === 'reduce') expect(style).toEqual({ animation: 'none', opacity: '0.6' });
      else expect(style.animation).not.toBe('none');
    }
  }
  expect(api).toEqual([]);
});

test('identity and the live status stay where they are with no theme at all, at every boundary', async ({ page }, info) => {
  const api: string[] = [];
  await page.route('**/api/**', route => { api.push(route.request().url()); return route.abort(); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{width:1440,height:900}, {width:480,height:900}, {width:760,height:900}, {width:761,height:900}, {width:1440,height:640}, {width:1440,height:641}, {width:1440,height:720}]) {
    await page.setViewportSize(viewport);
    await page.goto('/lab/scene.html?theme=christmas&clock=manual');
    const rectangles = [];
    for (const theme of ['christmas', 'halloween', 'none', 'valentine', 'harvest']) {
      await page.locator('label', { hasText: /^theme/ }).locator('select').selectOption(theme);
      const decoration = page.locator('.rail > .theme-shelf');
      if (theme !== 'none') {
        if (viewport.width > 760 && viewport.height > 640) await expect(decoration).toBeVisible();
        else await expect(decoration).toBeHidden();
        // Polled: a hidden one may still be the last theme's, on its way out.
        await expect.poll(() => decoration.evaluate(el => el.nextElementSibling?.classList.contains('rail-foot'))).toBe(true);
      }
      rectangles.push([await page.locator('.rail .viewer-chip').boundingBox(), await page.locator('.rail .feed').boundingBox()]);
    }
    const context = `${viewport.width}×${viewport.height}`;
    await info.attach(`identity-${viewport.width}x${viewport.height}.json`, {
      body: JSON.stringify({ viewport, christmas: rectangles[0], halloween: rectangles[1], none: rectangles[2] }, null, 2),
      contentType: 'application/json',
    });
    expect(rectangles[0], `Christmas vs Halloween at ${context}`).toEqual(rectangles[1]);
    expect(rectangles[0], `Christmas vs theme-none at ${context}`).toEqual(rectangles[2]);
    expect(rectangles[0], `Christmas vs Valentine's at ${context}`).toEqual(rectangles[3]);
    expect(rectangles[0], `Christmas vs harvest at ${context}`).toEqual(rectangles[4]);
  }
  expect(api).toEqual([]);
});
