// Общи помощници за тестовете
const fs = require('fs');
const path = require('path');

const mockSource = (name) => fs.readFileSync(path.join(__dirname, 'mocks', `${name}.js`), 'utf8');

// Отваря страница с избраните симулирани устройства; по подразбиране с изчистено хранилище
async function openPage(page, url, { mocks = [], clearStorage = true } = {}) {
  for (const name of mocks) await page.addInitScript({ content: mockSource(name) });
  if (clearStorage) {
    await page.goto('/index.html');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  }
  await page.goto(url);
}

// Кликва бутон, който може да е в затворено меню „Още“ – отваря менюто първо, както човек
async function clickInMenu(page, selector) {
  const inMenu = await page.$eval(selector, (element) => Boolean(element.closest('.action-menu'))).catch(() => false);
  if (inMenu) {
    const open = await page.$eval(selector, (element) => element.closest('.action-menu').open);
    if (!open) await page.$eval(selector, (element) => element.closest('.action-menu').querySelector('summary').click());
  }
  await page.click(selector);
}

const noHorizontalScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Грешките на страницата (pageerror) – тестовете проверяват, че списъкът е празен
function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

const hex = (bytes) => Array.from(bytes || [], (byte) => byte.toString(16).padStart(2, '0')).join('');

module.exports = { openPage, clickInMenu, noHorizontalScroll, collectErrors, hex };
