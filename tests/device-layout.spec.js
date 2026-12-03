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
