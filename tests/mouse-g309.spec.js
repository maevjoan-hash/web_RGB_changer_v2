// Мишката G309: свързване, DPI нива, запис в паметта, избор на бутон за функция
const { test, expect } = require('@playwright/test');
const { openPage, collectErrors } = require('./helpers');

async function openTab(page, number) {
  const tab = page.locator(`.settings-tab[data-tab="${number}"]`);
  if (!(await tab.isVisible())) {
    await tab.evaluate((element) => element.closest('.settings-menu').querySelector('[data-settings-menu-btn], [data-section]')?.click());
  }
  await tab.click();
}

async function connect(page) {
  await page.click('[data-device-action="connect"]');
  await expect(page.locator('#device-log')).toContainText('Мишката е свързана');
}

test.describe('G309', () => {
  test('connects and shows DPI stages', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/mouse.html', { mocks: ['g309'] });
    await connect(page);
    await openTab(page, 6);
    const stages = await page.$$eval('[data-dpi-stage]', (inputs) => inputs.map((input) => input.value));
    expect(stages).toEqual(['400', '800', '1200', '1600', '3200']);
    expect(errors).toEqual([]);
  });

  test('writes DPI levels to the mouse', async ({ page }) => {
    await openPage(page, '/mouse.html', { mocks: ['g309'] });
    await connect(page);
    await page.click('#device-write-dpi');
    await expect(page.locator('#device-log')).toContainText('DPI нивата са записани');
    const writes = await page.evaluate(() => window.__g309.writes);
    expect(writes.length).toBeGreaterThan(0);
  });

  test('buttons section selects a mouse button for a function', async ({ page }) => {
    await openPage(page, '/mouse.html');
    await page.click('[data-column="buttons"] .settings-panels');
    await page.click('[data-btn="LMB"]', { force: true });
    await expect(page.locator('#binding-target')).toContainText('Избран бутон');
  });
});
