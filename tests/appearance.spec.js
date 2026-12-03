// Менюто „Външен вид“ и акцентът, който следва подсветката
const { test, expect } = require('@playwright/test');
const { openPage, collectErrors } = require('./helpers');

const rootState = (page) => page.evaluate(() => ({
  accent: document.documentElement.style.getPropertyValue('--accent').trim(),
  ink: document.documentElement.style.getPropertyValue('--accent-ink').trim(),
  bg: document.documentElement.dataset.bg,
  density: document.documentElement.dataset.density
}));

async function openMenu(page) {
  await page.click('[data-appearance-btn]');
  await expect(page.locator('#appearance-panel')).toBeVisible();
}

test.describe('appearance', () => {
  test('contrast helpers', async ({ page }) => {
    await openPage(page, '/index.html');
    const result = await page.evaluate(() => {
      const { contrastRatio, readableAccent, inkFor } = window.Appearance;
      return {
        bw: contrastRatio('#ffffff', '#000000'),
        darkAccent: contrastRatio(readableAccent('#000000'), '#0a0a0b'),
        blue: readableAccent('#00b8fc'),
        inkLight: inkFor('#f2f2f2'),
        inkDeepBlue: inkFor('#3b1fa8')
      };
    });
    expect(result.bw).toBeCloseTo(21, 0);
    expect(result.darkAccent).toBeGreaterThanOrEqual(4.5);
    expect(result).toMatchObject({ blue: '#00b8fc', inkLight: '#0a0a0b', inkDeepBlue: '#ffffff' });
  });

  test('accent text is readable on panels and tinted fills', async ({ page }) => {
    await openPage(page, '/index.html');
    const worst = await page.evaluate(() => {
      const { PRESETS, readableAccent, contrastRatio } = window.Appearance;
      const mix = (accent, base, share) => {
        const c = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
        return `#${[0, 1, 2].map((i) => Math.round(c(accent, i) * share + c(base, i) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
      };
      return Math.min(...[...PRESETS, '#000000', '#ffffff', '#0000ff', '#3b1fa8'].flatMap((color) => {
        const accent = readableAccent(color);
        // Избраните бутони и раздели са оцветени с 10% от акцента (src/app.css)
        return ['#0a0a0b', '#141416', '#17171a', mix(accent, '#17171a', 0.1), mix(accent, '#0a0a0b', 0.1)]
          .map((background) => contrastRatio(accent, background));
      }));
    });
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });

  test('menu changes accent, background and density and persists across pages', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/index.html');
    expect(await rootState(page)).toMatchObject({ accent: '#ff2d78', bg: 'solid', density: 'comfortable' });
    await openMenu(page);
    await page.click('[data-accent="#00b8fc"]');
    await page.click('[data-bg-option="stars"]');
    await page.click('[data-density-option="compact"]');
    await page.goto('/keyboard.html?layout=80');
    expect(await rootState(page)).toMatchObject({ bg: 'stars', density: 'compact' });
    // На клавиатурата акцентът следва подсветката (статичен #a06bff); цветът от менюто важи при „Изключено“
    await page.$eval('.settings-tab[data-tab="2"]', (tab) => tab.click());
    await page.click('.effect-option:has(input[value="off"])');
    await expect.poll(async () => (await rootState(page)).accent).toBe('#00b8fc');
    expect(errors).toEqual([]);
  });

  test('custom colour', async ({ page }) => {
    await openPage(page, '/index.html');
    await openMenu(page);
    await page.$eval('#appearance-custom', (input) => {
      input.value = '#123456';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const expected = await page.evaluate(() => window.Appearance.readableAccent('#123456'));
    expect((await rootState(page)).accent).toBe(expected);
  });

  test('reset restores defaults', async ({ page }) => {
    await openPage(page, '/index.html');
    await openMenu(page);
    await page.click('[data-accent="#2ee6a6"]');
    await page.click('[data-bg-option="gradient"]');
    await page.click('[data-appearance-reset]');
    expect(await rootState(page)).toMatchObject({ accent: '#ff2d78', bg: 'solid', density: 'comfortable' });
  });

  test('appearance survives corrupt storage', async ({ page }) => {
    const errors = collectErrors(page);
    await openPage(page, '/index.html');
    await page.evaluate(() => localStorage.setItem('rgb-changer-appearance', '{oops'));
    await page.reload();
    expect(await rootState(page)).toMatchObject({ accent: '#ff2d78', bg: 'solid', density: 'comfortable' });
    expect(errors).toEqual([]);
  });

  test('accent follows lighting', async ({ page }) => {
    await openPage(page, '/keyboard.html?layout=80');
    await page.click('.color-swatch[data-color="#00e676"]');
    await expect.poll(async () => (await rootState(page)).accent).toBe('#00e676');
    await page.click('[data-column="lighting"] [data-settings-menu-btn], [data-section="lighting"]').catch(() => {});
    await page.$eval('.settings-tab[data-tab="2"]', (tab) => tab.click());
    await page.click('.effect-option:has(input[value="wave"])');
    await expect.poll(async () => (await rootState(page)).accent).toBe('#ff2d78');
  });

  test('headphones use the menu accent', async ({ page }) => {
    await openPage(page, '/index.html');
    await openMenu(page);
    await page.click('[data-accent="#7c5cff"]');
    await page.goto('/headphones.html');
    // Лилавото се изсветлява леко, за да е четимо върху панелите
    const expected = await page.evaluate(() => window.Appearance.readableAccent('#7c5cff'));
    expect(expected).not.toBe('#7c5cff');
    expect(await rootState(page)).toMatchObject({ accent: expected, ink: '#0a0a0b' });
  });

  test('reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      window.__frames = 0;
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => original((time) => {
        window.__frames += 1;
        callback(time);
      });
    });
    await openPage(page, '/index.html');
    await page.evaluate(() => localStorage.setItem('rgb-changer-appearance', JSON.stringify({ background: 'stars' })));
    await page.goto('/keyboard.html?layout=80');
    await page.$eval('.settings-tab[data-tab="2"]', (tab) => tab.click());
    await page.click('.effect-option:has(input[value="wave"])');
    const before = await page.evaluate(() => window.__frames);
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.__frames)).toBe(before);
    expect(await page.$eval('.key[data-key-id="W"]', (key) => getComputedStyle(key).animationName)).toBe('none');
  });

  test('menu keyboard and dismiss', async ({ page }) => {
    await openPage(page, '/index.html');
    await openMenu(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#appearance-panel')).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-appearance-btn'))).toBe(true);
    await openMenu(page);
    await page.mouse.click(5, 500);
    await expect(page.locator('#appearance-panel')).toBeHidden();
  });
});
