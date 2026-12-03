// Без хоризонтално превъртане на страницата при 375, 768, 1024 и 1440 px, на български и на английски
const { test, expect } = require('@playwright/test');
const { openPage, noHorizontalScroll } = require('./helpers');

const PAGES = ['index.html', 'mouse.html', 'mouse-gaming.html', 'keyboard.html?layout=80', 'keyboard.html?layout=120', 'headphones.html', 'webcam.html'];
const WIDTHS = [375, 768, 1024, 1440];

for (const locale of ['bg-BG', 'en-US']) {
  test.describe(`no horizontal scroll (${locale})`, () => {
    test.use({ locale });
    for (const url of PAGES) {
      test(url, async ({ page }) => {
        await openPage(page, `/${url}`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForTimeout(100);
          expect(await noHorizontalScroll(page), `${url} at ${width}px`).toBe(true);
        }
      });
    }
  });
}
