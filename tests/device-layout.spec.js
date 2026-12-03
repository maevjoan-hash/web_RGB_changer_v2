// Страница на устройство в три колони: профили | устройство | настройки (с превключвател на разделите)
const { test, expect } = require('@playwright/test');
const { openPage, noHorizontalScroll } = require('./helpers');

const box = (page, selector) => page.locator(selector).first().boundingBox();

test.describe('device layout', () => {
  test('three columns at 1440', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPage(page, '/keyboard.html?layout=80');
    const [rail, center, pane] = await Promise.all(['.profiles-rail', '.device-center', '.settings-pane'].map((s) => box(page, s)));
    expect(rail.x + rail.width).toBeLessThanOrEqual(center.x);
    expect(center.x + center.width).toBeLessThanOrEqual(pane.x);
    expect(Math.abs(rail.y - center.y)).toBeLessThan(80);
    expect(Math.abs(pane.y - center.y)).toBeLessThan(80);
    await expect(page.locator('h1.device-title')).toContainText('Клавиатура');
  });

  test('two columns at 1024', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await openPage(page, '/keyboard.html?layout=80');
    const [rail, stage, pane] = await Promise.all(['.profiles-rail', '.device-stage', '.settings-pane'].map((s) => box(page, s)));
    expect(rail.y + rail.height).toBeLessThanOrEqual(stage.y);
    expect(pane.x).toBeGreaterThanOrEqual(stage.x + stage.width);
  });

  for (const locale of ['bg-BG', 'en-US']) {
    test.describe(locale, () => {
      test.use({ locale });
      test(`one column at 375 (${locale})`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 800 });
        await openPage(page, '/keyboard.html?layout=80');
        const [stage, rail, pane] = await Promise.all(['.device-stage', '.profiles-rail', '.settings-pane'].map((s) => box(page, s)));
        expect(stage.y + stage.height).toBeLessThanOrEqual(rail.y);
        expect(rail.y + rail.height).toBeLessThanOrEqual(pane.y);
        expect(await noHorizontalScroll(page)).toBe(true);
      });
    });
  }

  test('headphones have no profiles rail', async ({ page }) => {
    await openPage(page, '/headphones.html');
    await expect(page.locator('.device-center')).toBeVisible();
    await expect(page.locator('.settings-pane')).toBeVisible();
    await expect(page.locator('.profiles-rail')).toHaveCount(0);
  });

  test('section switch routes device clicks', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPage(page, '/keyboard.html?layout=80');
    await expect(page.locator('[data-section="lighting"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-column="buttons"]')).toBeHidden();
    await page.click('.key[data-key-id="W"]');
    await expect(page.locator('#rgb-selection-count')).toContainText('Избрани: 1');

    await page.click('[data-section="buttons"]');
    await expect(page.locator('[data-column="lighting"]')).toBeHidden();
    await expect(page.locator('[data-section="buttons"]')).toHaveAttribute('aria-selected', 'true');
    await page.click('.key[data-key-id="Q"]');
    await expect(page.locator('#binding-target')).toContainText('Q');
    await expect(page.locator('.keyboard')).toHaveClass(/bindings-mode/);

    await page.click('[data-section="lighting"]');
    await page.click('.key[data-key-id="E"]');
    await expect(page.locator('#rgb-selection-count')).toContainText('Избрани: 2');
  });

  test('keyboard idle timers still live in Яркост и скорост', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await page.click('[data-device-action="connect"]');
    await expect(page.locator('#device-log')).toContainText('показва подсветката от сайта');
    await page.click('.settings-tab[data-tab="3"]');
    await expect(page.locator('#kb-idle')).toBeVisible();
  });
});

// Менюто „Още“ трябва да се вижда цялото при всички ширини и на двата езика
const MENU_PAGES = [
  { url: '/keyboard.html?layout=80', mock: 'g515', start: '[data-device-action="connect"]' },
  { url: '/mouse.html', mock: 'g309', start: '[data-device-action="connect"]' },
  { url: '/headphones.html', mock: 'xm5', start: '[data-hp-action="connect"]' },
  { url: '/webcam.html', mock: 'uvc', start: '[data-cam-action="start"]' }
];

for (const locale of ['bg-BG', 'en-US']) {
  test.describe(`action menu stays on screen (${locale})`, () => {
    test.use({ locale, permissions: ['camera'] });
    for (const { url, mock, start } of MENU_PAGES) {
      test(url, async ({ page }) => {
        await openPage(page, url, { mocks: [mock] });
        await page.click(start);
        const summary = page.locator('.action-menu:not([hidden]) > summary').first();
        await expect(summary).toBeVisible();
        for (const width of [375, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await summary.evaluate((element) => { element.parentElement.open = false; });
          await summary.click();
          await expect.poll(() => summary.evaluate((element) => {
            const r = element.parentElement.querySelector('.action-menu__list').getBoundingClientRect();
            return r.left >= 0 && r.right <= document.documentElement.clientWidth;
          }), `${url} at ${width}px`).toBe(true);
        }
      });
    }
  });
}

test('clicks in the Мишка и DPI tab do not pick lighting zones', async ({ page }) => {
  await openPage(page, '/mouse-gaming.html');
  await page.click('[data-section="buttons"]');
  await page.click('.settings-tab[data-tab="6"]');
  await page.click('[data-btn="LMB"]', { force: true });
  await expect(page.locator('.is-selected')).toHaveCount(0);
  await page.click('[data-section="lighting"]');
  await expect(page.locator('#rgb-selection-count')).not.toContainText('Избрани: 1');
});

test('headphones page uses the full width without a profiles column', async ({ page }) => {
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await openPage(page, '/headphones.html');
    const [center, header] = await Promise.all([box(page, '.device-center'), box(page, '.app-header')]);
    expect(Math.abs(center.x - header.x), `at ${width}px`).toBeLessThan(2);
    const [title, main] = await Promise.all([box(page, '.device-title'), box(page, '.device-page')]);
    expect(Math.abs(title.y - main.y), `at ${width}px`).toBeLessThan(2);
  }
});
