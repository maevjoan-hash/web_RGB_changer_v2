// Снимки на всички страници при 375, 768, 1024 и 1440 px за преглед от собственика (не е проверка)
const { test } = require('@playwright/test');
const path = require('path');
const { openPage } = require('./helpers');

const PAGES = {
  home: 'index.html',
  keyboard: 'keyboard.html?layout=80',
  mouse: 'mouse.html',
  'mouse-gaming': 'mouse-gaming.html',
  headphones: 'headphones.html',
  webcam: 'webcam.html'
};
const WIDTHS = [375, 768, 1024, 1440];

for (const [name, url] of Object.entries(PAGES)) {
  test(`screens: ${name}`, async ({ page }) => {
    await openPage(page, `/${url}`);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(150);
      await page.screenshot({
        path: path.join(__dirname, '..', 'test-results', 'screens', `${name}-${width}.png`),
        fullPage: true
      });
    }
  });
}
