// Клавиатурата G515: свързване, цветове по клавиши, неактивност, запис в паметта, Fn, четене на паметта
const { test, expect } = require('@playwright/test');
const zlib = require('zlib');
const { openPage, clickInMenu, collectErrors, hex } = require('./helpers');

const g515 = (page) => page.evaluate(() => {
  const s = window.__g515;
  const zone = (n) => Array.from(s.frame.get(n) || [], (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    mode: s.mode, sw: s.swFlags, ev: s.evFlags, power: s.power, frames: s.frames,
    color: s.effect && Array.from(s.effect.params.slice(0, 3), (b) => b.toString(16).padStart(2, '0')).join(''),
    zoneA: zone(1), zoneQ: zone(17), commits: s.commits.length
  };
});

async function connect(page) {
  await page.click('[data-device-action="connect"]');
  await expect(page.locator('#device-log')).toContainText('показва подсветката от сайта');
}

async function paintWasdRed(page) {
  for (const key of ['W', 'A', 'S', 'D']) await page.click(`.key[data-key-id="${key}"]`);
  await page.click('.color-swatch[data-color="#ff1744"]');
  await page.click('[data-action="clear-selection"]');
}

test.describe('G515', () => {
  test('connects and paints per-key colours', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await paintWasdRed(page);
    await connect(page);
    const state = await g515(page);
    expect(state).toMatchObject({ mode: 'host', sw: 3, ev: 4, color: 'a06bff', zoneA: 'ff1744', zoneQ: 'a06bff' });
    expect(errors).toEqual([]);
  });

  test('idle dims and key press wakes', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await connect(page);
    await page.waitForTimeout(1700); // фалшивата двойка събития след поемане се пренебрегва 1,5 s
    await page.evaluate(() => window.__g515.idle());
    await expect.poll(() => g515(page)).toMatchObject({ ev: 2, color: '30204d' });
    await expect.poll(() => g515(page), { timeout: 5000 }).toMatchObject({ power: 3 });
    await page.evaluate(() => window.__g515.activity());
    await expect.poll(() => g515(page)).toMatchObject({ power: 1, ev: 4, color: 'a06bff' });
  });

  test('reclaims after power cycle', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await connect(page);
    await page.evaluate(() => window.__g515.powerCycle());
    await expect.poll(() => g515(page), { timeout: 8000 }).toMatchObject({ mode: 'host', sw: 3 });
  });

  test('auto-connects on reload and stays off after disconnect', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await connect(page);
    await page.reload();
    await expect(page.locator('#device-log')).toContainText('автоматично');
    await clickInMenu(page, '[data-device-action="disconnect"]');
    await expect(page.locator('#device-log')).toContainText('Връзката е прекъсната');
    await page.reload();
    await page.waitForTimeout(800);
    await expect(page.locator('[data-device-action="connect"]')).toBeVisible();
  });

  test('saves effect and timers to memory', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await connect(page);
    await page.click('[data-device-action="save"]');
    await expect(page.locator('#device-log')).toContainText(/записан/i);
    const files = await page.evaluate(() => ({ profile: window.__g515.files[0x0008], dir: window.__g515.files[0x0000] }));
    expect(hex(files.profile.slice(41, 52))).toBe('01a06bff02000000000000');
    expect(files.profile[74]).toBe(0);
    expect(hex(files.profile.slice(2, 6))).toBe('00020004'); // таймерите от клавиатурата: 2 s и 4 s
    const dir = Buffer.from(files.dir);
    expect(zlib.crc32(dir.subarray(4))).toBe(dir.readUInt32BE(0));
    expect(zlib.crc32(Buffer.from(files.profile))).toBe(dir.readUInt32BE(10));
  });

  test('Fn search finds a hidden zone', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await page.evaluate(() => window.__g515.hideZone(150));
    await connect(page);
    await clickInMenu(page, '[data-device-action="find-fn"]');
    await page.click('[data-fn-zone="0"]');
    for (;;) {
      await expect(page.locator('[data-fn-search]')).toBeVisible();
      const question = await page.textContent('#fn-search-question');
      const lit = await page.evaluate(() => (window.__g515.frame.get(150) || []).join(',') === '0,230,118');
      await page.click(`[data-fn-answer="${lit ? 'yes' : 'no'}"]`);
      if (question.startsWith('Последна')) break;
      await expect(page.locator('#fn-search-question')).not.toHaveText(question);
    }
    await expect(page.locator('#device-log')).toContainText('зона 150');
  });

  test('memory scan writes nothing', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80', { mocks: ['g515'] });
    await connect(page);
    const before = (await g515(page)).commits;
    await clickInMenu(page, '[data-device-action="read-memory"]');
    await expect(page.locator('#device-log')).toContainText('Паметта е прочетена', { timeout: 30000 });
    expect((await g515(page)).commits).toBe(before);
  });
});
