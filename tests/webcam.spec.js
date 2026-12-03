// Уеб камерата: настройки според възможностите, профили, снимка
const { test, expect } = require('@playwright/test');
const { openPage, collectErrors } = require('./helpers');

test.use({ permissions: ['camera', 'clipboard-read', 'clipboard-write'] });

const setRange = (page, key, value) => page.$eval(`[data-control="${key}"]`, (input, next) => {
  input.value = next;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, value);

async function openTab(page, number) {
  const tab = page.locator(`.settings-tab[data-tab="${number}"]`);
  if (!(await tab.isVisible())) {
    await tab.evaluate((element) => element.closest('.settings-menu').querySelector('[data-settings-menu-btn], [data-section]')?.click());
  }
  await tab.click();
}

async function start(page) {
  await openPage(page, '/webcam.html', { mocks: ['uvc'] });
  await page.click('[data-cam-action="start"]');
  await expect(page.locator('#device-log')).toContainText('пусната');
}

test.describe('webcam', () => {
  test('controls follow capabilities', async ({ page }) => {
    const errors = collectErrors(page);
    await start(page);
    const panel1 = await page.$$eval('[data-controls="1"] [data-control]', (list) => list.map((x) => x.dataset.control));
    expect(panel1).toEqual(['brightness', 'contrast', 'saturation', 'sharpness']);
    await expect(page.locator('#webcam-badge')).toContainText('1280 × 720');
    expect(errors).toEqual([]);
  });

  test('manual value switches mode to manual', async ({ page }) => {
    await start(page);
    await openTab(page, 2);
    await setRange(page, 'exposureTime', 500);
    await expect.poll(() => page.evaluate(() => ({ t: window.__uvc.camera.exposureTime, m: window.__uvc.camera.exposureMode })))
      .toEqual({ t: 500, m: 'manual' });
    expect(await page.inputValue('[data-control="exposureMode"]')).toBe('manual');
  });

  test('profiles store values', async ({ page }) => {
    await start(page);
    await setRange(page, 'brightness', 180);
    await expect(page.locator('#device-log')).toContainText('Запазено в профил 1');
    await page.click('.profile-btn[data-profile="2"]');
    await setRange(page, 'contrast', 40);
    await expect(page.locator('#device-log')).toContainText('Запазено в профил 3');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rgb-changer-webcam')));
    expect(Object.values(stored.cameras)[0].profiles).toEqual([{ brightness: 180 }, {}, { contrast: 40 }]);
  });

  test('snapshot downloads png', async ({ page }) => {
    await start(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-cam-action="snapshot"]')]);
    expect(download.suggestedFilename()).toMatch(/^snimka-\d{14}\.png$/);
  });
});
