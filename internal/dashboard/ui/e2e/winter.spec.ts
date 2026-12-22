import { expect, test, type Page } from '@playwright/test';
import { arrived, coveredBy, SETS } from './seasonal';

// Winter's own: one scene that changes by the day from the first of December
// to the end of February, laid out differently on every installation, and
// played with by the cursor. What it draws covering nothing, and its
// animals' counts, are seasonal.spec.ts's.

const DESKTOP = { width: 1440, height: 900 };
const layer = (page: Page) => page.locator('.seasonal-overlay');
const shelf = (page: Page) => page.locator('.winter-shelf');

async function open(page: Page, query: string, path = '/') {
  await page.goto(`${path}?${query}`);
  await expect(layer(page)).toBeAttached();
  await arrived(page);
}

// A stroke of the cursor from one point to another, in steps a hand might
// make.
async function stroke(page: Page, from: [number, number], to: [number, number], steps = 14) {
  await page.mouse.move(...from);
  await page.mouse.move(...to, { steps });
}

test('it changes through the winter, a part at a time, without a hitch', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(DESKTOP);
  await page.goto('/?theme-tour&theme-day=12-01');
  const day = page.getByRole('slider', { name: 'Day of winter' });
  const seen: string[] = [];
  for (const to of [5, 19, 31, 34, 48, 64, 73, 79, 87]) {
    await day.fill(String(to));
    await expect(page.locator('html')).toHaveAttribute('data-winter', /^\d\d-\d\d$/);
    seen.push([
      await page.locator('html').getAttribute('data-winter'), await layer(page).getAttribute('data-species'), await layer(page).getAttribute('data-guest') ?? '-',
      await shelf(page).getAttribute('data-tree'), await shelf(page).getAttribute('data-kit'),
    ].join(' '));
  }
  expect(seen).toEqual([
    '12-06 robins - christmas green',
    '12-20 robins - christmas presents',
    '01-01 robins - christmas opened',
    '01-04 robins fox christmas none',
    '01-18 foxes - frosted cocoa',
    '02-03 robins fox budding snowdrops',
    '02-12 cupids - budding chocolates',
    '02-18 robins hare catkins daffodils',
    '02-26 hares - catkins daffodils',
  ]);
  await expect(page.locator('[data-hare]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('the daemon says what day it is', async ({ page }) => {
  await page.route('**/api/config', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), theme: 'christmas', theme_day: '12-27', theme_seed: 99 } });
  });
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-winter', '12-27');
  await expect(shelf(page)).toHaveAttribute('data-kit', 'opened');
});

test('leaving winter takes its colours with it', async ({ page }) => {
  await page.goto('/?theme=none');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-winter');
  expect(await page.locator('html').getAttribute('style')).toBeFalsy();
});

test('each installation has a landscape of its own, the same every visit', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(DESKTOP);
  const look = async (seed: number) => {
    await open(page, `theme-day=12-22&theme-seed=${seed}`, '/config');
    await expect(page.locator('[data-snow]').first()).toBeAttached();
    await page.waitForTimeout(300);
    return page.evaluate(() => ({
      snow: [...document.querySelectorAll('main [data-snow], .seasonal-overlay [data-snow]')].map((el) => el.getAttribute('d')).join('|'),
      stars: document.querySelector('[data-constellation]')?.innerHTML,
      landmark: ['data-landmark', 'data-side'].map((a) => document.querySelector('[data-landmark]')?.getAttribute(a)).join(' '),
    }));
  };
  const [mine, again, theirs] = [await look(2), await look(2), await look(7)];
  expect(again).toEqual(mine);
  expect(theirs.snow).not.toBe(mine.snow);
  expect(theirs.stars).not.toBe(mine.stars);
  expect(theirs.landmark).not.toBe(mine.landmark);
});

// How much of the drift's picture, where it is not see-through, lies over
// text or a control.
const driftOver = (page: Page) => page.evaluate(async () => {
  const image = document.querySelector<SVGImageElement>('[data-landmark] g > image');
  const main = document.querySelector('main');
  const matrix = image?.getScreenCTM();
  if (!image || !main || !matrix) return null;
  const picture = new Image();
  picture.src = image.href.baseVal;
  await picture.decode();
  const canvas = new OffscreenCanvas(picture.naturalWidth, picture.naturalHeight);
  const ink = canvas.getContext('2d')!;
  ink.drawImage(picture, 0, 0);
  const { data, width, height } = ink.getImageData(0, 0, canvas.width, canvas.height);
  const boxes = [...main.querySelectorAll('button, input, select, textarea, svg, canvas')].map((el) => el.getBoundingClientRect());
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    boxes.push(...range.getClientRects());
  }
  // The picture carries on under the cards, which it is cut to.
  const cards = [...main.querySelectorAll('[data-ledge="card"]')].map((el) => el.getBoundingClientRect());
  const within = (b: DOMRect, at: DOMPoint) => at.x > b.left && at.x < b.right && at.y > b.top && at.y < b.bottom;
  const [w, h] = [image.width.baseVal.value, image.height.baseVal.value];
  let over = 0;
  for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) {
    if (data[(y * width + x) * 4 + 3] < 40) continue;
    const at = new DOMPoint((x / width) * w, (y / height) * h).matrixTransform(matrix);
    if (!cards.some((b) => within(b, at)) && boxes.some((b) => within(b, at))) over++;
  }
  return over;
});

test('the drift on a card\'s corner covers no text or control', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const stood: string[] = [];
  for (const [width, seed] of [[1440, 2], [1440, 11], [1280, 4]] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/history', '/metrics', '/config']) {
      await open(page, `theme-day=12-31&theme-seed=${seed}`, path);
      await page.waitForTimeout(300);
      const over = await driftOver(page);
      if (over !== null) stood.push(path);
      expect(over ?? 0, `${path} at ${width}, seed ${seed}`).toBe(0);
    }
  }
  expect(stood.length).toBeGreaterThan(5);
});

// A page no theme has been told about: only its boxes' edges are marked.
const STRANGE = `
  <div data-ledge="rule" style="height: 96px; border-bottom: 1px solid #555"><button style="float: right; margin-top: 60px">Somewhere else</button><b>A page</b></div>
  <div style="display: grid; grid-template-columns: 1fr 260px 190px; gap: 44px; margin-top: 58px; align-items: start">
    <div data-ledge="card" id="square" style="border: 1px solid #555; min-height: 90px; padding: 20px"><p>square corners</p></div>
    <div data-ledge="card" id="round" style="border: 1px solid #555; min-height: 170px; border-radius: 44px; padding: 40px"><button>Press</button></div>
    <div data-ledge="card" id="soft" style="border: 1px solid #555; min-height: 120px; border-radius: 9px; padding: 20px">soft</div>
  </div>`;

for (const day of ['12-22', '01-18', '02-03', '02-26']) {
  test(`on ${day} it dresses a page it knows nothing of, and follows that as it changes`, async ({ page }) => {
    test.setTimeout(60_000);
    const winter = SETS.find((set) => set.overlay === '[data-species]')!;
    await page.setViewportSize(DESKTOP);
    await open(page, `theme-day=${day}&theme-seed=2`, '/logs');
    await page.locator('main').evaluate((main, html) => { main.innerHTML = html; }, STRANGE);
    // Each of its cards has snow along its own top, between its own corners.
    const lying = () => page.evaluate(() => ['square', 'round', 'soft'].map((id) => {
      const el = document.getElementById(id)!, card = el.getBoundingClientRect();
      const steep = parseFloat(getComputedStyle(el).borderTopLeftRadius) * 0.29;
      return [...document.querySelectorAll('.seasonal-overlay [data-snow]')].map((snow) => snow.getBoundingClientRect())
        .some((r) => r.width > 0 && r.left >= card.left + steep - 0.5 && r.right <= card.right - steep + 0.5 && r.bottom >= card.top - 1 && r.bottom <= card.top + steep + 1);
    }));
    // By the end of February it has all gone.
    if (day !== '02-26') await expect.poll(lying).toEqual([true, true, true]);
    await page.waitForTimeout(600);
    expect(await coveredBy(page, winter, ['parts'])).toEqual([]);
    expect(await driftOver(page) ?? 0).toBe(0);

    // Icicles hang from the foot of a list, wherever it now ends.
    const hung = () => page.evaluate(() => {
      const foot = document.getElementById('square')!.getBoundingClientRect();
      return [...document.querySelectorAll('[data-icicle]')].map((el) => el.getBoundingClientRect())
        .filter((r) => r.left >= foot.left && r.right <= foot.right).map((r) => Math.round(r.top - foot.bottom));
    });
    const icy = day === '12-22' || day === '01-18';
    for (const rows of [6, 1]) {
      await page.locator('#square').evaluate((el, n) => { el.innerHTML = Array.from({ length: n }, (_, i) => `<p>row ${i}</p>`).join(''); }, rows);
      if (icy) {
        await expect.poll(async () => { const tops = await hung(); return tops.length > 0 && tops.every((y) => Math.abs(y) <= 1); }).toBe(true);
      }
      await page.waitForTimeout(400);
      expect(await coveredBy(page, winter, ['parts']), `${rows} rows`).toEqual([]);
      expect(await driftOver(page) ?? 0).toBe(0);
    }
  });
}

test('the sidebar\'s night fits a sidebar of another shape', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=12-22');
  const fits = () => page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const [rail, foot, sky, card] = [box('.rail'), box('.rail-foot'), box('.winter-shelf .sky'), box('.winter-shelf .card')];
    return {
      // Edge to edge, but for the rail's own border.
      sky: Math.abs(sky.left - rail.left) <= 1 && Math.abs(sky.right - rail.right) <= 1.5 && Math.abs(sky.bottom - rail.bottom) <= 1.5,
      card: card.left < foot.left && card.right > foot.right && card.top < foot.top && card.bottom > foot.bottom,
      within: card.left > rail.left && card.right < rail.right && card.bottom < rail.bottom,
    };
  });
  const well = { sky: true, card: true, within: true };
  await expect.poll(fits).toEqual(well);
  await page.addStyleTag({ content: '.rail { width: 300px; padding: 40px 30px 30px !important; } .shell { grid-template-columns: 300px 1fr !important; }' });
  await expect.poll(fits).toEqual(well);
  await page.locator('.rail-foot').evaluate((el) => { el.append(Object.assign(document.createElement('p'), { textContent: 'one more line' })); });
  await expect.poll(fits).toEqual(well);
});

test('what is at the foot of the rail stays exactly where it is without a theme', async ({ page }) => {
  test.setTimeout(60_000);
  const places = () => page.evaluate(() => ['.viewer-chip', '.feed', '.feed small', '.rail nav'].map((s) => {
    const r = document.querySelector(`.rail ${s.replace('.rail ', '')}`)!.getBoundingClientRect();
    return [r.left, r.top, r.height];
  }));
  for (const viewport of [DESKTOP, { width: 1440, height: 660 }, { width: 1440, height: 600 }, { width: 390, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/?theme=none');
    await arrived(page);
    const plain = await places();
    await open(page, 'theme-day=12-22');
    await expect.poll(places, `${viewport.width}x${viewport.height}`).toEqual(plain);
  }
});

test('in a shorter window the tree shrinks, then goes', async ({ page }) => {
  const tall = async (height: number) => {
    await page.setViewportSize({ width: 1440, height });
    await open(page, 'theme-day=12-22');
    const tree = shelf(page).locator('.tree');
    return await tree.count() ? (await tree.boundingBox())!.height : 0;
  };
  const [full, short, shorter] = [await tall(900), await tall(740), await tall(650)];
  expect(full).toBeCloseTo(150, 0);
  expect(short).toBeLessThan(full);
  expect(short).toBeGreaterThan(70);
  expect(shorter).toBe(0);
});

test('a cursor brushes snow off a ledge, and it drifts back', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=12-31&theme-seed=7');
  // How much snow lies on the queue's card, by the area under its line.
  const lying = () => page.evaluate(() => {
    const card = document.querySelector('.queue-board')!.getBoundingClientRect();
    const cap = [...document.querySelectorAll<SVGPathElement>('[data-snow]')].find((el) => Math.abs(el.parentElement!.getBoundingClientRect().bottom - card.top) < 6 && Math.abs(el.getBoundingClientRect().left - card.left) < 20);
    return (cap?.getAttribute('d')?.match(/-[\d.]+/g) ?? []).reduce((n, d) => n - Number(d), 0);
  });
  const card = (await page.locator('.queue-board').boundingBox())!;
  const before = await lying();
  expect(before).toBeGreaterThan(200);
  await stroke(page, [card.x + 120, card.y - 4], [card.x + card.width - 60, card.y - 4]);
  await expect(page.locator('[data-ground] [data-fleck]').first()).toBeAttached();
  await expect.poll(lying).toBeLessThan(before * 0.5);
  await page.mouse.move(700, 800);
  await expect.poll(lying, { timeout: 20_000 }).toBeGreaterThan(before * 0.6);
});

test('a cursor snaps icicles off, and they fall', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=01-14&theme-seed=7');
  const card = (await page.locator('.queue-board').boundingBox())!;
  const hanging = () => page.locator('[data-icicle]:not([transform])').count();
  await expect.poll(hanging).toBeGreaterThan(8);
  const before = await hanging();
  await stroke(page, [card.x + 10, card.y + card.height + 9], [card.x + card.width - 10, card.y + card.height + 9]);
  await expect.poll(hanging).toBeLessThan(before - 5);
});

test('the fox in the burrow looks out, and ducks from a cursor', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=12-22&theme-seed=2');
  await expect(page.locator('[data-landmark="burrow"]')).toBeAttached();
  const peeking = page.locator('[data-peeking]');
  await expect(peeking).toBeAttached({ timeout: 10_000 });
  // Its box is that of the whole strip of faces, so its middle is worked out.
  const face = await peeking.locator('svg').evaluate((el: SVGSVGElement) => {
    const middle = new DOMPoint(el.x.baseVal.value + el.width.baseVal.value / 2, el.y.baseVal.value + el.height.baseVal.value / 2);
    const { x, y } = middle.matrixTransform((el.parentNode as SVGGElement).getScreenCTM()!);
    return { x, y };
  });
  await stroke(page, [face.x + 50, face.y - 70], [face.x, face.y], 5);
  await expect(peeking).toHaveCount(0);
  // It does not come up under the cursor's nose.
  await page.waitForTimeout(3500);
  await expect(peeking).toHaveCount(0);
});

test('a robin comes to see a cursor that has stopped, but not one of someone typing', async ({ page }) => {
  test.setTimeout(60_000);
  // Nothing moves by itself for a long while, so only the cursor can be why.
  await page.addInitScript(() => { Math.random = () => 0.999; });
  await page.setViewportSize(DESKTOP);
  const robins = page.locator('[data-robin]');
  const moving = page.locator('[data-robin]:not([data-action="idle"])');
  // How far the nearer of them is from x.
  const apart = (x: number) => robins.evaluateAll((els, to) => Math.min(...els.map((el) => { const b = el.getBoundingClientRect(); return Math.abs(b.x + b.width / 2 - to); })), x);
  // The first outing of the day is the second robin's own; it is let go by.
  const settle = async () => {
    await open(page, 'theme-day=12-22&theme-seed=7');
    await expect(robins).toHaveCount(2);
    await expect(moving).toHaveCount(1, { timeout: 10_000 });
    await expect(moving).toHaveCount(0);
  };
  const spot = 640;
  await settle();
  expect(await apart(spot)).toBeGreaterThan(150);
  await page.mouse.move(spot - 20, 262);
  await page.mouse.move(spot, 260, { steps: 3 });
  await expect.poll(() => apart(spot), { timeout: 8000 }).toBeLessThan(75);

  await settle();
  const before = await apart(spot);
  await page.getByPlaceholder(/owner\/repo/).pressSequentially('acme/widgets#1');
  await page.mouse.move(spot - 20, 262);
  await page.mouse.move(spot, 260, { steps: 3 });
  await page.waitForTimeout(2500);
  expect(await apart(spot)).toBeCloseTo(before, 0);
});

test('flicking the tree shakes it, and the stars join up near a cursor', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=12-22&theme-seed=7');
  const tree = shelf(page).locator('.tree');
  const box = (await tree.boundingBox())!;
  await stroke(page, [box.x + 5, box.y + box.height * 0.55], [box.x + box.width - 5, box.y + box.height * 0.55], 6);
  await expect.poll(() => tree.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  const pattern = shelf(page).locator('[data-constellation]');
  const star = (await pattern.locator('circle').first().boundingBox())!;
  await stroke(page, [star.x + 30, star.y + 30], [star.x, star.y], 3);
  await expect(pattern).toHaveClass(/found/);
});

test('reduced motion draws the same winter, standing still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(DESKTOP);
  await open(page, 'theme-day=01-01&theme-seed=2');
  await page.waitForTimeout(500);
  const all = () => page.evaluate(() => ['.seasonal-overlay', '.winter-shelf'].map((s) => document.querySelector(s)!.innerHTML));
  const before = await all();
  await stroke(page, [300, 172], [900, 176]);
  await page.waitForTimeout(2500);
  expect(await all()).toEqual(before);
  await expect(page.locator('[data-fleck]')).toHaveCount(0);
});
