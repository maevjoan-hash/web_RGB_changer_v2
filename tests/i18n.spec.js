// На английски не бива да остава видим български текст – на всяка страница, раздел, таб и меню
const { test, expect } = require('@playwright/test');
const { openPage, collectErrors } = require('./helpers');

test.use({ locale: 'en-US', permissions: ['camera', 'clipboard-read', 'clipboard-write'] });

const cyrillicOnPage = (page) => page.evaluate(() => {
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('script, style') && /[А-Яа-я]/.test(node.nodeValue)) found.push(node.nodeValue.trim().slice(0, 80));
  }
  document.querySelectorAll('*').forEach((element) => ['aria-label', 'title', 'placeholder'].forEach((name) => {
    const value = element.getAttribute(name);
    if (value && /[А-Яа-я]/.test(value)) found.push(`@${name}: ${value.slice(0, 80)}`);
  }));
  if (/[А-Яа-я]/.test(document.title)) found.push(`title: ${document.title}`);
  return found;
});

// Обикаля всички табове/раздели и отваря всички менюта, събирайки намерения български текст
async function sweep(page) {
  const found = new Set(await cyrillicOnPage(page));
  for (const control of await page.$$('[data-section], .settings-tab')) {
    await control.evaluate((element) => element.click());
    await page.waitForTimeout(60);
    (await cyrillicOnPage(page)).forEach((text) => found.add(text));
  }
  await page.$$eval('.action-menu', (menus) => menus.forEach((menu) => { menu.open = true; }));
  (await cyrillicOnPage(page)).forEach((text) => found.add(text));
  return [...found];
}

const PAGES = [
  ['index.html', []],
  ['mouse.html', []],
  ['mouse-gaming.html', []],
  ['keyboard.html?layout=60', []],
  ['keyboard.html?layout=75', []],
  ['keyboard.html?layout=100', []],
  ['keyboard.html?layout=120', []],
  ['headphones.html', []],
  ['webcam.html', []]
];

test.describe('English has no Bulgarian left', () => {
  for (const [url] of PAGES) {
    test(`page ${url}`, async ({ page }) => {
      const errors = collectErrors(page);
      await openPage(page, `/${url}`);
      expect(await sweep(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('keyboard connected', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await page.click('[data-device-action="connect"]');
    await expect(page.locator('#device-log')).toContainText('lighting from the site');
    expect(await sweep(page)).toEqual([]);
  });

  test('mouse connected', async ({ page }) => {
    await openPage(page, '/mouse.html', { mocks: ['g309'] });
    await page.click('[data-device-action="connect"]');
    await expect(page.locator('#device-log')).toContainText('connected');
    expect(await sweep(page)).toEqual([]);
  });

  test('headphones connected', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await page.click('[data-hp-action="connect"]');
    await expect(page.locator('#device-log')).toContainText('connected');
    expect(await sweep(page)).toEqual([]);
  });

  test('webcam running', async ({ page }) => {
    await openPage(page, '/webcam.html', { mocks: ['uvc'] });
    await page.click('[data-cam-action="start"]');
    await expect(page.locator('#webcam-badge')).toBeVisible();
    expect(await sweep(page)).toEqual([]);
  });
});
