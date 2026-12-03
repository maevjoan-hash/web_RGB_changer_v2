// Слушалките Sony WH-1000XM5 през Web Serial
const { test, expect } = require('@playwright/test');
const { openPage, clickInMenu, collectErrors } = require('./helpers');

const xm5 = (page) => page.evaluate(() => {
  const s = window.__xm5;
  return { E: s.E, T: s.T, V: s.V, L: s.L, preset: s.preset, eq: s.eq.join(','), dsee: s.dsee, stc: s.stc, sent: s.sent, acks: s.acks };
});

async function connect(page) {
  await page.click('[data-hp-action="connect"]');
  await expect(page.locator('#device-log')).toContainText('Слушалките са свързани');
}

// Табовете в колоните (за да се стигне до еквалайзера и функциите)
async function openTab(page, number) {
  const tab = page.locator(`.settings-tab[data-tab="${number}"]`);
  if (!(await tab.isVisible())) {
    await tab.evaluate((element) => document.querySelector(`[data-section="${element.closest('.settings-column').dataset.column}"]`)?.click());
  }
  await tab.click();
}

test.describe('WH-1000XM5', () => {
  test('reads state on connect', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await expect(page.locator('#hp-status-mode')).toHaveText('Шумопотискане');
    await expect(page.locator('#hp-status-battery')).toContainText('72%');
    await expect(page.locator('#hp-info-firmware')).toHaveText('1.2.6');
    expect(await page.inputValue('#hp-level')).toBe('12');
    expect(errors).toEqual([]);
  });

  test('mode, level and voice reach the headset', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await page.click('.effect-option:has(input[value="ambient"])');
    await expect.poll(() => xm5(page)).toMatchObject({ E: 1, T: 1 });
    await page.waitForTimeout(300); // потвърждението от слушалките идва малко след командата
    await page.$eval('#hp-level', (input) => {
      input.value = 5;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.check('#hp-voice');
    await expect.poll(() => xm5(page)).toMatchObject({ L: 5, V: 1 });
    await page.click('.effect-option:has(input[value="off"])');
    await expect.poll(() => xm5(page)).toMatchObject({ E: 0, L: 5, V: 1 });
  });

  test('EQ preset and band', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await openTab(page, 2);
    await page.selectOption('#hp-eq-preset', String(0x14));
    await expect.poll(() => xm5(page)).toMatchObject({ preset: 0x14 });
    await page.waitForTimeout(300); // лентите на готовата настройка идват с отговора
    await page.$eval('[data-band="0"]', (input) => {
      input.value = 6;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => xm5(page)).toMatchObject({ preset: 0xa0, eq: '10,16,12,15,12,9' });
  });

  test('DSEE and Speak-to-Chat', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await openTab(page, 3);
    await page.check('#hp-dsee');
    await page.check('#hp-stc');
    await expect.poll(() => xm5(page)).toMatchObject({ dsee: 1, stc: 0 });
  });

  test('headset button updates the page and every message is ACKed', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await page.evaluate(() => window.__xm5.press());
    await expect(page.locator('#hp-status-mode')).toContainText('Околен звук');
    await expect.poll(async () => { const s = await xm5(page); return s.acks === s.sent; }).toBe(true);
  });

  test('auto-connects after reload and stays off after disconnect', async ({ page }) => {
    await openPage(page, '/headphones.html', { mocks: ['xm5'] });
    await connect(page);
    await page.reload();
    await expect(page.locator('#device-log')).toContainText('автоматично');
    await clickInMenu(page, '[data-hp-action="disconnect"]');
    await page.reload();
    await page.waitForTimeout(600);
    await expect(page.locator('[data-hp-action="connect"]')).toBeVisible();
  });
});
