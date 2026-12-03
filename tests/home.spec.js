// Началната страница: карти като в G HUB с име, състояние и умалено изображение
const { test, expect } = require('@playwright/test');
const { openPage, collectErrors, noHorizontalScroll } = require('./helpers');

const card = (page, id) => page.locator(`a.device-card[data-home-device="${id}"]`);

test.describe('home', () => {
  test('cards show names and statuses', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/index.html', { mocks: ['g515'] });
    await page.evaluate(() => sessionStorage.setItem('g515-granted', '1'));
    await page.reload();
    await expect(card(page, 'keyboard').locator('h2')).toHaveText('Клавиатура');
    await expect(card(page, 'keyboard').locator('[data-home-status]')).toHaveText('Разрешена · свързва се автоматично');
    await expect(card(page, 'mouse').locator('[data-home-status]')).toHaveText('Не е свързана');
    await expect(card(page, 'headphones').locator('[data-home-status]')).toHaveText('Не е свързана');
    await expect(card(page, 'webcam').locator('[data-home-status]')).toHaveText('Камера');
    for (const id of ['keyboard', 'mouse', 'headphones', 'webcam']) {
      await expect(card(page, id).locator('svg')).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });

  test('headphones granted over Bluetooth show as allowed', async ({ page }) => {
    await openPage(page, '/index.html', { mocks: ['xm5'] });
    await page.evaluate(() => sessionStorage.setItem('xm5-granted', '1'));
    await page.reload();
    await expect(card(page, 'headphones').locator('[data-home-status]')).toHaveText('Разрешена · свързва се автоматично');
  });

  test('missing device APIs mean not connected and no error', async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      delete Navigator.prototype.hid;
      delete Navigator.prototype.serial;
    });
    await openPage(page, '/index.html');
    await expect(card(page, 'keyboard').locator('[data-home-status]')).toHaveText('Не е свързана');
    await expect(card(page, 'headphones').locator('[data-home-status]')).toHaveText('Не е свързана');
    expect(errors).toEqual([]);
  });

  test('cards link to pages', async ({ page }) => {
    await openPage(page, '/index.html');
    const links = {
      keyboard: 'keyboard.html', mouse: 'mouse.html', headphones: 'headphones.html', webcam: 'webcam.html'
    };
    for (const [id, href] of Object.entries(links)) {
      await expect(card(page, id)).toHaveAttribute('href', href);
    }
    await card(page, 'webcam').click();
    await expect(page).toHaveURL(/webcam\.html$/);
  });

  test('two columns at 1024, one at 375', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await openPage(page, '/index.html');
    let [a, b] = await Promise.all([card(page, 'keyboard').boundingBox(), card(page, 'mouse').boundingBox()]);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);

    await page.setViewportSize({ width: 375, height: 800 });
    [a, b] = await Promise.all([card(page, 'keyboard').boundingBox(), card(page, 'mouse').boundingBox()]);
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect(await noHorizontalScroll(page)).toBe(true);
  });
});
