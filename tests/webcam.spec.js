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
    await tab.evaluate((element) => document.querySelector(`[data-section="${element.closest('.settings-column').dataset.column}"]`)?.click());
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

  test('snapshot right after start waits for the first frame', async ({ page }) => {
    const errors = collectErrors(page);
    // Камерата още не е дала кадър: видеото отчита 0×0, докато тестът не „пусне“ първия кадър
    await page.addInitScript(() => {
      let ready = false;
      const proto = HTMLMediaElement.prototype;
      const videoProto = HTMLVideoElement.prototype;
      const original = (object, name) => Object.getOwnPropertyDescriptor(object, name).get;
      const readyState = original(proto, 'readyState');
      const width = original(videoProto, 'videoWidth');
      const height = original(videoProto, 'videoHeight');
      Object.defineProperty(proto, 'readyState', { configurable: true, get() { return ready ? readyState.call(this) : 0; } });
      Object.defineProperty(videoProto, 'videoWidth', { configurable: true, get() { return ready ? width.call(this) : 0; } });
      Object.defineProperty(videoProto, 'videoHeight', { configurable: true, get() { return ready ? height.call(this) : 0; } });
      window.__releaseFrame = () => {
        ready = true;
        document.querySelector('video').dispatchEvent(new Event('loadeddata'));
      };
    });
    await openPage(page, '/webcam.html', { mocks: ['uvc'] });
    await page.click('[data-cam-action="start"]');
    await expect(page.locator('[data-cam-action="snapshot"]')).toBeVisible();
    await page.waitForTimeout(500); // истинският кадър вече е там, но страницата още го вижда като 0×0
    const downloadPromise = page.waitForEvent('download', { timeout: 8000 });
    await page.$eval('[data-cam-action="snapshot"]', (button) => button.click());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__releaseFrame());
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    expect(errors).toEqual([]);
  });

  test('snapshot downloads png', async ({ page }) => {
    await start(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-cam-action="snapshot"]')]);
    expect(download.suggestedFilename()).toMatch(/^snimka-\d{14}\.png$/);
  });
});
