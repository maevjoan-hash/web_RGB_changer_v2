// --- ВЪНШЕН ВИД НА САЙТА ---
// Меню „Външен вид“: акцентен цвят (6 готови + свой), фон (плътно черно, звезди, мек преливащ) и плътност.
// Изборът се пази в браузъра и важи за всички страници. Скриптът се зарежда в <head>, за да приложи вида преди
// първото изрисуване; самото меню се построява след зареждането на страницата.
// Акцентът на страниците с подсветка следва основния ѝ цвят при „статичен“ и „дишане“; при „вълна“, „дъга“,
// „изключено“ и на страниците без подсветка е цветът от менюто. Тъмен цвят се изсветлява до четим контраст.
const Appearance = (() => {
  const STORAGE_KEY = 'rgb-changer-appearance';
  const PRESETS = ['#ff2d78', '#00b8fc', '#7c5cff', '#2ee6a6', '#ff9f1a', '#f2f2f2'];
  const DEFAULTS = { accent: '#ff2d78', background: 'solid', density: 'comfortable' };
  const BACKGROUNDS = ['solid', 'stars', 'gradient'];
  const DENSITIES = ['comfortable', 'compact'];
  const PANEL_BG = '#17171a';
  const TINT = 0.1;
  const DARK_INK = '#0a0a0b';
  const LIGHT_INK = '#ffffff';
  const FOLLOWED_EFFECTS = ['static', 'breathing'];

  // --- ЦВЕТОВЕ ---
  const isHex = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const toRgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const toHex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

  const luminance = (hex) => {
    const [r, g, b] = toRgb(hex).map((value) => {
      const channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const contrastRatio = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };

  const toHsl = ([r, g, b]) => {
    const [rn, gn, bn] = [r / 255, g / 255, b / 255];
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
    return [h / 6, s, l];
  };

  const fromHsl = ([h, s, l]) => {
    if (s === 0) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const channel = (t) => {
      const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (x < 1 / 6) return p + (q - p) * 6 * x;
      if (x < 1 / 2) return q;
      if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
      return p;
    };
    return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)].map((value) => value * 255);
  };

  // Акцентният текст стои върху черния фон, върху панелите (най-светлият е #17171a) и върху избрани бутони,
  // оцветени с 10% от акцента (вж. color-mix в src/app.css). Проверява се най-лошият от тези фонове.
  const mix = (hex, base, share) => {
    const [a, b] = [toRgb(hex), toRgb(base)];
    return toHex(a.map((value, index) => value * share + b[index] * (1 - share)));
  };
  const worstContrast = (hex) => Math.min(contrastRatio(hex, PANEL_BG), contrastRatio(hex, mix(hex, PANEL_BG, TINT)));

  // Изсветлява цвета, докато текстът в него стане четим навсякъде (контраст ≥ 4.5)
  const readableAccent = (hex) => {
    const color = isHex(hex) ? hex.toLowerCase() : DEFAULTS.accent;
    if (worstContrast(color) >= 4.5) return color;
    const [h, s, l] = toHsl(toRgb(color));
    for (let lightness = l; lightness <= 1; lightness += 0.02) {
      const candidate = toHex(fromHsl([h, s, Math.min(1, lightness)]));
      if (worstContrast(candidate) >= 4.5) return candidate;
    }
    return LIGHT_INK;
  };

  // Цветът на текста върху акцентен бутон – който от двата контрастира повече
  const inkFor = (hex) => (contrastRatio(hex, DARK_INK) >= contrastRatio(hex, LIGHT_INK) ? DARK_INK : LIGHT_INK);

  // --- СЪСТОЯНИЕ ---
  const load = () => {
    let stored = {};
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      stored = {};
    }
    return {
      accent: isHex(stored.accent) ? stored.accent.toLowerCase() : DEFAULTS.accent,
      background: BACKGROUNDS.includes(stored.background) ? stored.background : DEFAULTS.background,
      density: DENSITIES.includes(stored.density) ? stored.density : DEFAULTS.density
    };
  };

  let state = load();
  let deviceAccent = null;

  const apply = () => {
    const root = document.documentElement;
    const accent = readableAccent(deviceAccent ?? state.accent);
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-ink', inkFor(accent));
    root.dataset.bg = state.background;
    root.dataset.density = state.density;
    document.dispatchEvent(new CustomEvent('appearancechange', { detail: { ...state } }));
  };

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Без localStorage изборът важи до затваряне на страницата
    }
  };

  const get = () => ({ ...state });
  const set = (partial) => {
    state = { ...state, ...partial };
    save();
    apply();
    renderPanel();
  };
  const reset = () => set({ ...DEFAULTS });
  const setDeviceAccent = (hex) => {
    deviceAccent = isHex(hex) ? hex.toLowerCase() : null;
    apply();
  };

  apply();

  // --- МЕНЮ ---
  let panel = null;
  let button = null;

  function renderPanel() {
    if (!panel) return;
    panel.querySelectorAll('[data-accent]').forEach((swatch) => {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.accent === state.accent));
    });
    panel.querySelectorAll('[data-bg-option]').forEach((option) => {
      option.setAttribute('aria-pressed', String(option.dataset.bgOption === state.background));
    });
    panel.querySelectorAll('[data-density-option]').forEach((option) => {
      option.setAttribute('aria-pressed', String(option.dataset.densityOption === state.density));
    });
    panel.querySelector('#appearance-custom').value = state.accent;
  }

  const close = (returnFocus) => {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  };

  const open = () => {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    // На компютър панелът е под бутона; на телефон CSS го прави панел отдолу
    const rect = button.getBoundingClientRect();
    panel.style.top = `${rect.bottom + window.scrollY + 8}px`;
    panel.style.right = `${Math.max(16, document.documentElement.clientWidth - rect.right)}px`;
    panel.querySelector('[aria-pressed="true"], button').focus();
  };

  const build = () => {
    button = document.querySelector('[data-appearance-btn]');
    if (!button) return;
    const t = typeof I18n !== 'undefined' ? I18n.t : (text) => text;
    panel = document.createElement('div');
    panel.id = 'appearance-panel';
    panel.className = 'appearance-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('Външен вид'));
    panel.hidden = true;
    panel.innerHTML = `
      <div class="appearance-panel__head">
        <h2 class="appearance-panel__title">${t('Външен вид')}</h2>
        <button type="button" class="panel-btn icon-btn" data-appearance-close aria-label="${t('Затвори')}">✕</button>
      </div>
      <section class="appearance-group">
        <h3 class="field__label">${t('Акцентен цвят')}</h3>
        <div class="appearance-swatches">
          ${PRESETS.map((color) => `<button type="button" class="appearance-swatch" data-accent="${color}"
            style="--swatch: ${color}" aria-label="${color}"></button>`).join('')}
          <label class="appearance-custom">
            <input type="color" id="appearance-custom" />
            <span>${t('Свой цвят')}</span>
          </label>
        </div>
      </section>
      <section class="appearance-group">
        <h3 class="field__label">${t('Фон')}</h3>
        <div class="segmented appearance-options">
          <button type="button" class="panel-btn" data-bg-option="solid">${t('Плътно черно')}</button>
          <button type="button" class="panel-btn" data-bg-option="stars">${t('Звезди')}</button>
          <button type="button" class="panel-btn" data-bg-option="gradient">${t('Мек преливащ')}</button>
        </div>
      </section>
      <section class="appearance-group">
        <h3 class="field__label">${t('Плътност')}</h3>
        <div class="segmented appearance-options">
          <button type="button" class="panel-btn" data-density-option="comfortable">${t('Просторно')}</button>
          <button type="button" class="panel-btn" data-density-option="compact">${t('Компактно')}</button>
        </div>
      </section>
      <button type="button" class="panel-btn appearance-reset" data-appearance-reset>${t('Върни стандартния вид')}</button>
    `;
    document.body.append(panel);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    renderPanel();

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (panel.hidden) open();
      else close(false);
    });
    panel.addEventListener('click', (event) => {
      const target = event.target.closest('button');
      if (!target) return;
      if (target.dataset.accent) set({ accent: target.dataset.accent });
      else if (target.dataset.bgOption) set({ background: target.dataset.bgOption });
      else if (target.dataset.densityOption) set({ density: target.dataset.densityOption });
      else if (target.hasAttribute('data-appearance-reset')) reset();
      else if (target.hasAttribute('data-appearance-close')) close(true);
    });
    panel.querySelector('#appearance-custom').addEventListener('input', (event) => set({ accent: event.target.value }));
    document.addEventListener('click', (event) => {
      if (!panel.contains(event.target) && event.target !== button) close(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close(true);
    });
  };

  // Акцентът следва подсветката на клавиатурата и мишките (rgb.js изпраща „rgbchange“ при всяка промяна)
  const followLighting = () => {
    const device = document.querySelector('.keyboard, .mouse-svg');
    if (!device || !window.RgbChanger?.getLighting) return;
    const update = () => {
      const lighting = window.RgbChanger.getLighting();
      setDeviceAccent(lighting && FOLLOWED_EFFECTS.includes(lighting.effect) ? lighting.color : null);
    };
    device.addEventListener('rgbchange', update);
    update();
  };

  document.addEventListener('DOMContentLoaded', () => {
    build();
    followLighting();
  });

  return { PRESETS, DEFAULTS, get, set, reset, setDeviceAccent, readableAccent, inkFor, contrastRatio };
})();
window.Appearance = Appearance;
