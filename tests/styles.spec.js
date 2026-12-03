// Компилираният Tailwind файл, локални шрифтове и черният фон на посока C
const { test, expect } = require('@playwright/test');
const { openPage } = require('./helpers');

const PAGES = ['index.html', 'mouse.html', 'mouse-gaming.html', 'keyboard.html?layout=80', 'headphones.html', 'webcam.html'];

for (const url of PAGES) {
  test(`uses the compiled stylesheet and local fonts: ${url}`, async ({ page }) => {
    const external = [];
    page.on('request', (request) => {
      if (!request.url().startsWith('http://localhost')) external.push(request.url());
    });
    await openPage(page, `/${url}`);
    await expect(page.locator('link[rel="stylesheet"][href="css/app.css"]')).toHaveCount(1);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(10, 10, 11)');
    const fonts = await page.evaluate(async () => {
      await document.fonts.load('600 16px "Roboto Condensed"', 'АБВ ABC');
      await document.fonts.load('400 16px "Inter"', 'АБВ ABC');
      return [document.fonts.check('600 16px "Roboto Condensed"', 'АБВ'), document.fonts.check('400 16px "Inter"', 'АБВ')];
    });
    expect(fonts).toEqual([true, true]);
    expect(external).toEqual([]);
  });
}
