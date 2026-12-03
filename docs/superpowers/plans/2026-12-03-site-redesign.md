# Site Redesign (Tailwind, direction C) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole site the approved G HUB-like look (direction C), a three-column device page, G HUB-style home cards and an "Appearance" menu, on a Tailwind v4 stylesheet compiled into the repo, without changing any device behaviour.

**Architecture:** First rebuild a Playwright test suite with simulated devices (`navigator.hid`, `navigator.serial`, camera) and prove it passes on today's site. Then replace `style.css` with `src/app.css` (Tailwind v4 source: tokens in `@theme`, the existing class names re-implemented in `@layer components`) compiled to `css/app.css`, add `appearance.js` (menu + accent engine) and `ui-shell.js` (section switcher for the right-hand settings pane), and rework the page HTML into the new layout. Scripts keep their current class names and data hooks wherever possible.

**Tech Stack:** Static HTML + vanilla JS; Tailwind CSS v4 via `@tailwindcss/cli` 4.3.5 (dev-only, output committed); Playwright `@playwright/test` 1.65.1 (dev-only); Barlow Condensed + Inter as local woff2 (from `@fontsource/barlow-condensed` 5.x and `@fontsource/inter` 5.x, OFL).

**Spec:** `docs/superpowers/specs/2026-12-03-site-redesign-design.md` (Bulgarian; approved).

## Global Constraints

- No internet and no build step at runtime: pages load only local files (`css/app.css`, `fonts/*.woff2`, existing `*.js`). `start.bat` and `windows/server.ps1` stay unchanged.
- Device behaviour must not change (WebHID/Web Serial flows, profiles, saving to devices, i18n).
- Every new visible string goes through `I18n.t()` (Bulgarian key) and gets an English entry in `i18n-en.js`; static HTML text must be a dictionary key so `translateTree()` translates it.
- Colours (from the spec): background `#0a0a0b`, panel `#141416`, device case `#18181b`, line `#232327`, text `#f1f1f3`, muted `#8a8a93`; semantic green "connected", red errors.
- Accent presets (mockup C, in this order): `#ff2d78`, `#00b8fc`, `#7c5cff`, `#2ee6a6`, `#ff9f1a`, `#f2f2f2`; default `#ff2d78`.
- Typography: display/headings/labels Barlow Condensed 600/700 uppercase with letter-spacing; text/buttons Inter 400/500/600; scale 12/14/16/20/28/40 px.
- Radius 6 px for controls/panels, 12 px for home cards; no drop shadows except the accent glow under the device.
- Density: control height 38 px (comfortable, default) / 32 px (compact).
- Text contrast ≥ 4.5:1; visible focus ring in the accent colour; `prefers-reduced-motion` stops stars, glow pulsing and RGB animations; SVG icons, no emoji.
- No horizontal page scroll at 375, 768, 1024 and 1440 px, in Bulgarian and English.
- Device page breakpoints: ≥ 1200 px three columns (profiles ~200 px | device | settings ~360 px); 900–1199 px profiles move above the device as a segmented control, two columns; < 900 px one column (device, profiles, settings).

## Review Focus

1. A custom accent that is pure black (`#000000`) or pure white must still give readable accent text and readable text on accent buttons → covered in Task 3 (`readableAccent`/`inkFor` tests).
2. `localStorage` blocked, empty or holding broken JSON must fall back to defaults without errors → Task 3 test `appearance survives corrupt storage`.
3. Long English labels at 375 px must not cause horizontal scroll or clipped buttons → Task 4 layout test runs at 375 px in `en-US`.
4. Switching the settings section from "Подсветка" to "Бутони" must make key clicks select a binding target (not colour) and back again → Task 4 test `section switch routes device clicks`.
5. With `prefers-reduced-motion: reduce`, the stars background is drawn once and not animated, and RGB effect animations are off → Task 3 test `reduced motion`.

---

### Task 1: Test harness with simulated devices (baseline on today's site)

**Files:**
- Create: `package.json`, `package-lock.json`, `.gitignore` (`node_modules/`, `test-results/`, `playwright-report/`)
- Create: `playwright.config.js`, `tests/static-server.js`
- Create: `tests/mocks/g515.js`, `tests/mocks/g309.js`, `tests/mocks/xm5.js`, `tests/mocks/uvc.js`
- Create: `tests/keyboard-g515.spec.js`, `tests/mouse-g309.spec.js`, `tests/headphones-xm5.spec.js`, `tests/webcam.spec.js`, `tests/i18n.spec.js`, `tests/layout.spec.js`, `tests/helpers.js`

**Interfaces:**
- Produces: `npm test` (runs all specs); `tests/helpers.js` exports `openPage(page, path, { mocks = [], locale = 'bg-BG', clearStorage = true })`, `clickInMenu(page, selector)` (opens the enclosing `.action-menu` first), `noHorizontalScroll(page): Promise<boolean>`.
- Each mock is an init script that defines a fake device on `Navigator.prototype` and exposes its state on `window.__g515` / `window.__g309` / `window.__xm5` / `window.__uvc` for assertions.

- [ ] **Step 1: Tooling.** `package.json` with devDependencies `@playwright/test` `1.65.1`, `@tailwindcss/cli` `4.3.5`, `@fontsource/barlow-condensed` and `@fontsource/inter` (latest 5.x older than two weeks, exact versions); scripts `"test": "playwright test"`, `"build:css": "tailwindcss -i src/app.css -o css/app.css --minify"`, `"watch:css": "tailwindcss -i src/app.css -o css/app.css --watch"`. `playwright.config.js`: `webServer` runs `node tests/static-server.js` on port 8080 (serves the repo root, `Cache-Control: no-store`), Chromium only, `launchOptions.executablePath` from `process.env.CHROMIUM_PATH` when set, `args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']`, `permissions: ['clipboard-read', 'clipboard-write']`, default `locale: 'bg-BG'`.

- [ ] **Step 2: Mocks.**
  - `g515.js`: HID++ 2.0 long reports at device index `0xFF`. Features: `0x0000, 0x0001, 0x0003, 0x0005, 0x0020, 0x0011, 0x8071, 0x8081, 0x1b10, 0x4523, 0x4540, 0x8040, 0x8101, 0x1b05`.
    - `0x8071`: effects `0x00, 0x01, 0x0a, 0x15, 0x16, 0x17`; fn5 swControl; fn7 timers, defaulting to idle 2 s and sleep 4 s; fn8 power; events on fn `0x10`.
    - `0x8081`: fn0 zone bitmap with pages 0–2 as on the real G515 (zones 1–79, 97–111, 254), plus fn5, fn6 and fn7 frames.
    - `0x8101` file storage:
      - starts with the factory directory `5e 38 09 25 01 01 81 01 40 63 99 6d ec 01 01 ff` at `0x0100`;
      - and the factory profile at `0x0101`: header `01 01 00 3c 01 2c`, name `ff`×24, records `18 ff 00 81 80 aa ff 00 00 64 00` / zeros / `19 ff 00 81 80 aa ff 00 00 64 00` / zeros, flags `03`, then `00`×8, `10 00 01 00 00 00 00 ff`, `ff`×8;
      - fn2/fn3/fnC/fn7/fn8/fn9 behave as a buffer and file store; fn8 on a missing user file returns error `0x04`.
    - Helpers on `window.__g515`: `idle()`, `activity()`, `powerCycle()`, `unplug()`, `plug()`.
    - `navigator.hid` is a single object with `requestDevice`, and `getDevices`, which returns the device after a `sessionStorage` grant. The fake device has `vendorId 0x046d`, `productName 'G515 LS TKL'` and a long-report collection.
  - `g309.js`: read `logitech.js` (mouse panel, `ONBOARD_PROFILES` `0x8100`, `EXTENDED_DPI` `0x2202`, layout detection) and serve one valid onboard profile sector built with `LogitechHidpp.withCrc`. It needs 5 DPI stages (400/800/1200/1600/3200, default stage 3), the standard button entries, `0x8100` fn5/6/7/8/0x10/0x20/0x30/0x40/0xB0/0xC0, name `G309`, and battery via `0x1004`. The test passes when "Свържи мишката" leads to the DPI stages UI and "Запиши DPI нивата" writes the sector.
  - `xm5.js`: Web Serial port with `getInfo().bluetoothServiceClassId = '956c7b26-d49a-4ba8-b03f-b17d393cb6e2'`.
    - Framing: `3E … 3C`, escape `3D x&0xEF`, sum checksum, ACK type `01` with seq `1-n`.
    - Replies: init `01 00 03 00 20 16 00 00`; fw `05 02 len "1.2.6"`; ambient `67/69 17 01 E T V L`; battery `23 00 72 00`; EQ `57/59 00 preset 06 …+10`; DSEE `e7/e9 01 v`; STC `f7/f9 0c v 01`.
    - `window.__xm5.press()` cycles the mode and sends `69 17`.
  - `uvc.js`: patches `MediaStreamTrack.prototype.getCapabilities/getSettings/applyConstraints/label`.
    - Capabilities: brightness, contrast, saturation and sharpness 0–255; exposureMode `continuous/manual`; exposureTime 3–2047; whiteBalanceMode; colorTemperature 2000–6500 step 10; focusMode; focusDistance 0–250; zoom 100–500; pan and tilt ±36000; width ≤ 1920, height ≤ 1080, frameRate ≤ 30.
    - Label `'Razer Kiyo X'`. Applied constraints are recorded in `window.__uvc.applied`.

- [ ] **Step 3: Specs against today's site** (assert behaviour, not styling):
  - `keyboard-g515.spec.js`:
    - `connects and paints per-key colours`: A=zone 1 red after painting WASD red;
    - `idle dims and key press wakes`: power 3 after sleep−idle; ev flags 4→2→4;
    - `reclaims after power cycle`;
    - `auto-connects on reload` and `stays off after Прекъсни`;
    - `saves effect and timers to memory`: user profile at `0x0008` has rec1 `01 a0 6b ff 02 …`, flags `00`, header bytes 2–5 equal to the selected timers; directory CRC valid;
    - `Fn finder and halving search find zone 150`: mock variant with an extra hidden zone;
    - `memory scan writes nothing`.
  - `mouse-g309.spec.js`: `connects and shows DPI stages`, `writes DPI levels`, `button binding badge`.
  - `headphones-xm5.spec.js`: `reads state on connect`, `mode/level/voice reach the headset`, `EQ preset and band`, `DSEE and Speak-to-Chat`, `headset button updates page`, `every device message is ACKed`, `auto-connect after reload`.
  - `webcam.spec.js`: `controls follow capabilities`, `manual value switches mode to manual`, `profiles store values` (`[{"brightness":180},{},{"contrast":40}]` scenario), `snapshot downloads png`.
  - `i18n.spec.js`: visits every page, keyboard layout, tab and menu in `en-US`, including connected states with the mocks. Asserts no Cyrillic in visible text, `aria-label`, `title`, `placeholder`, `<option>` or `document.title`.
  - `layout.spec.js`: `noHorizontalScroll` for every page at 375/768/1024/1440, `bg-BG` and `en-US`.

- [ ] **Step 4: Run** `npm test` (set `CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` if Playwright's bundled browser is missing). Expected: all specs PASS on the current site. Fix mocks/specs, never the site, until green.

- [ ] **Step 5: Commit** `test: Playwright suite with simulated G515, G309, XM5 and webcam`.

### Task 2: Tailwind pipeline, local fonts and the component layer (replaces style.css)

**Files:**
- Create: `src/app.css`, `css/app.css` (generated, committed), `fonts/barlow-condensed-600.woff2`, `fonts/barlow-condensed-700.woff2`, `fonts/inter-400.woff2`, `fonts/inter-500.woff2`, `fonts/inter-600.woff2` (latin + cyrillic subsets)
- Modify: all six `*.html` (`<link rel="stylesheet" href="css/app.css">` instead of `style.css`)
- Delete: `style.css`
- Test: `tests/styles.spec.js`

**Interfaces:**
- Produces: CSS custom properties on `:root` — `--accent` (default `#ff2d78`), `--accent-ink`, `--control-h` (`38px`); Tailwind theme colours `bg`, `surface`, `case`, `line`, `ink`, `muted`, `ok`, `danger`, `accent`, `accent-ink`; fonts `font-display`, `font-sans`.
- Produces: every class name currently used by the scripts keeps working with the new look. The list: `panel-btn`, `panel-btn--primary`, `panel-btn--danger`, `icon-btn`, `segmented`, `profile-btn`, `action-menu`, `action-menu__list`, `settings-panel`, `settings-hint`, `panel-note`, `panel-actions`, `field`, `field__label`, `field__select`, `range-field`, `range-field__label`, `effect-options`, `effect-option`, `hp-toggle`, `hp-control`, `hp-modes`, `hp-eq`, `hp-eq__band`, `hp-info`, `color-row`, `color-picker`, `color-presets`, `color-swatch`, `selection-count`, `binding-*`, `device-bar`, `device-log`, `device-log--error`, `device-summary`, `device-help`, `device-help__code`, `device-notice`, `device-details`, `device-block`, `dpi-stages`, `is-active-stage`, `fn-finder`, `fn-choice`, `live-toggle`, `webcam-*`, `keyboard`, `key`, `mouse-*`, `rgb-on`, `rgb-effect-*`, `is-selected`, `is-binding-target`, `has-binding`, `bindings-mode`, `is-busy`, `is-disabled`, `is-auto`, `visually-hidden`, plus the headphones SVG classes `hp-*`.

- [ ] **Step 1: Write failing test** `tests/styles.spec.js`, `uses the compiled stylesheet and local fonts`. On every page: a `link[href="css/app.css"]` exists, no request goes to a host other than `localhost` (collect via `page.on('request')`), `getComputedStyle(document.body).backgroundColor === 'rgb(10, 10, 11)'`, and `document.fonts.check('600 16px "Barlow Condensed"')` is true after `document.fonts.ready`.
- [ ] **Step 2: Run** `npx playwright test tests/styles.spec.js`. Expected: FAIL (no `css/app.css`).
- [ ] **Step 3: Implement `src/app.css`.**
  - `@import "tailwindcss";`, then `@source "../*.html"; @source "../*.js";`.
  - `@font-face` for the five woff2 files with `font-display: swap`, falling back to `system-ui`.
  - `@theme` with the Global Constraints tokens.
  - `@layer base`: body background and text, focus ring `outline: 2px solid var(--accent)`, `[hidden]{display:none!important}`, reduced-motion rule.
  - `@layer components`: the class list above, restyled in direction C. Reuse the behaviour of the existing rules in `style.css`: RGB keyframes and `@property --rgb-hue/--rgb-breath`, keyboard unit sizing with `--x/--y/--w/--h`, mouse SVG states, headphones SVG states, webcam frame. Change only the look.
  - Copy the fonts from `node_modules/@fontsource/*/files/` into `fonts/`. Build with `npm run build:css`.
- [ ] **Step 4: Run** `npm test`. Expected: `styles.spec.js` PASS and all Task 1 specs still PASS.
- [ ] **Step 5: Commit** `style: Tailwind v4 stylesheet in direction C, local fonts, drop style.css`.

### Task 3: Appearance menu and accent engine

**Files:**
- Create: `appearance.js`
- Modify: all six `*.html`: load `appearance.js` in `<head>`; add `<button type="button" class="panel-btn icon-btn" data-appearance-btn aria-label="Външен вид">` with a palette SVG in the header, before `#connected-devices-btn`
- Modify: `script.js`: draw stars only when `document.documentElement.dataset.bg === 'stars'`, and start or stop on the `appearancechange` event
- Modify: `src/app.css` (`[data-bg]` and `[data-density]` rules, the appearance panel, the glow under `.device-stage`), `i18n-en.js` (new keys)
- Test: `tests/appearance.spec.js`

**Interfaces:**
- Produces: `window.Appearance` with:
  - `PRESETS: string[]`;
  - `DEFAULTS: { accent: '#ff2d78', background: 'solid', density: 'comfortable' }`;
  - `get(): { accent: string, background: 'solid' | 'stars' | 'gradient', density: 'comfortable' | 'compact' }`;
  - `set(partial): void`, `reset(): void`, `setDeviceAccent(hex: string | null): void`;
  - `readableAccent(hex): string`: lightens in HSL until the contrast against `#0a0a0b` is ≥ 4.5;
  - `inkFor(hex): '#0a0a0b' | '#ffffff'`: whichever contrasts more;
  - `contrastRatio(a, b): number`.
- Storage key `rgb-changer-appearance` (JSON of `get()`). `document.documentElement` carries `data-bg`, `data-density`, `--accent` (`readableAccent(deviceAccent ?? userAccent)`) and `--accent-ink`. `document` dispatches `appearancechange` with `detail: get()`.
- Device accent: if `window.RgbChanger?.getLighting` exists, listen to `rgbchange` on `.keyboard, .mouse-svg`. Effect `static` or `breathing` → `setDeviceAccent(lighting.color)`; `wave`, `spectrum` or `off` → `setDeviceAccent(null)`. Per-key colours and brightness are ignored (spec decision).

- [ ] **Step 1: Write failing tests** in `tests/appearance.spec.js`:
  - `contrast helpers`: `contrastRatio('#ffffff', '#000000') ≈ 21`; `contrastRatio(readableAccent('#000000'), '#0a0a0b') >= 4.5`; `readableAccent('#00b8fc') === '#00b8fc'`; `inkFor('#f2f2f2') === '#0a0a0b'`; `inkFor('#7c5cff') === '#ffffff'`.
  - `menu changes accent, background and density and persists across pages`: choose preset 2 and "Звезди" and "Компактно" on `index.html`. On `keyboard.html` the root has `data-bg="stars"`, `data-density="compact"` and `--accent: #00b8fc`.
  - `custom colour`: set the `<input type="color" id="appearance-custom">` to `#123456`. Assert `--accent` equals `readableAccent('#123456')`.
  - `reset restores defaults`.
  - `appearance survives corrupt storage`: `localStorage['rgb-changer-appearance'] = '{oops'`, then the page loads with no `pageerror` and with the defaults.
  - `accent follows lighting`: on `keyboard.html`, pick swatch `#00e676` with static → `--accent` is `#00e676`; choose the "Вълна" effect → `--accent` is the menu accent.
  - `headphones use the menu accent`: the XM5 page `--accent` equals the menu accent.
  - `reduced motion`: with `emulateMedia({ reducedMotion: 'reduce' })` and the stars background, no `requestAnimationFrame` callback runs for 1 s (count them via an init script). `getComputedStyle(key).animationName === 'none'` with the wave effect.
  - `menu keyboard and dismiss`: Escape closes it and focus returns to the button; a click outside closes it.
- [ ] **Step 2: Run** `npx playwright test tests/appearance.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement `appearance.js`.**
  - It runs in `<head>`: apply the stored state immediately, then build the panel on `DOMContentLoaded`.
  - The panel is `#appearance-panel` with `role="dialog"` and `aria-label` from `I18n.t('Външен вид')`. Contents, in this order: "Акцентен цвят" (6 preset buttons + `#appearance-custom`), "Фон" (Плътно черно / Звезди / Мек преливащ), "Плътност" (Просторно / Компактно), "Върни стандартния вид".
  - Desktop: a dropdown under the button. Phone (< 640 px): a bottom sheet.
  - Every `localStorage` access is wrapped in `try`/`catch`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS (all suites).
- [ ] **Step 5: Commit** `feat: Appearance menu (accent, background, density) and accent that follows lighting`.

### Task 4: Three-column device pages

**Files:**
- Create: `ui-shell.js`
- Modify: `keyboard.html`, `mouse.html`, `mouse-gaming.html`, `headphones.html`, `webcam.html` (new layout markup), `sony-headphones.js` and `webcam.js` (`selectTab`: update the menu label only if `[data-settings-menu-btn]` exists), `src/app.css`, `i18n-en.js`, and the Task 1 specs (selectors only)
- Test: `tests/device-layout.spec.js`

**Interfaces:**
- Consumes: `rgb.js` activates a column on `focusin`/`pointerdown` and dispatches `settings-column-change`; `bindings.js` `updateMode` reads `.settings-column.is-active` and tab 5.
- Produces: page skeleton:
  - **Header:** back link, variant switcher (`.layout-switcher` as today), `[data-appearance-btn]`, `#connected-devices-btn`.
  - **`<main class="device-page">`**, a grid of three areas:
    - `<aside class="profiles-rail" data-profiles aria-label="Профили">`. Leave it out on `headphones.html`.
    - `<section class="device-center">` containing `<h1 class="device-title">` (static per page: "Клавиатура", "Офис мишка", "Геймърска мишка", "Слушалки Sony WH-1000XM5", "Уеб камера"; the keyboard appends the layout label), then `<div data-device-actions>`, then `<div class="device-stage">` with today's visual.
    - `<aside class="settings-pane" data-settings-pane>`. It contains `<div class="section-switch" role="tablist" data-section-switch>`, one `<button role="tab" data-section="<column>">` per column, and the existing `<section class="settings-menu settings-column" data-column="…">` blocks. Each block's dropdown is replaced by `<div class="tab-row" role="tablist">`, which keeps the same `.settings-tab[data-tab]` buttons and the `.settings-panels` container.
  - `ui-shell.js`: when a `[data-section]` button is clicked, show that column, hide the others (`hidden`), set `aria-selected`, and dispatch `new FocusEvent('focusin', { bubbles: true })` on the shown column. The first section is selected on load.

- [ ] **Step 1: Write failing tests** in `tests/device-layout.spec.js`:
  - `three columns at 1440`: on `keyboard.html`, the bounding boxes of `.profiles-rail`, `.device-center` and `.settings-pane` are side by side in that order.
  - `two columns at 1024`: `.profiles-rail` is above `.device-stage` and `.settings-pane` is to the right.
  - `one column at 375`: the order is device, profiles, settings, with no horizontal scroll in `bg-BG` and `en-US`.
  - `headphones have no profiles rail`.
  - `section switch routes device clicks`: with "Подсветка" selected, clicking key W makes `#rgb-selection-count` read "Избрани: 1". After selecting "Бутони", clicking key Q shows `#binding-target` containing "Q" and `.keyboard` has `bindings-mode`. Switching back, clicking E makes the count "Избрани: 2".
  - `keyboard idle timers still live in Яркост и скорост`: `#kb-idle` is visible after selecting tab 3 when connected.
- [ ] **Step 2: Run** `npx playwright test tests/device-layout.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the markup, `ui-shell.js` and the layout CSS (grid areas and the breakpoints from Global Constraints). Profiles in the rail render as a vertical list on wide screens and as a segmented control below 1200 px; this is CSS only, because `rgb.js` and `webcam.js` markup is unchanged. In the Task 1 specs, update only the selectors that the new markup changed.
- [ ] **Step 4: Run** `npm test`. Expected: PASS (all suites).
- [ ] **Step 5: Commit** `feat: three-column device pages with settings sections`.

### Task 5: G HUB-style home page and final checks

**Files:**
- Modify: `index.html` (cards), `script.js` (`updateHomeStatus()`), `src/app.css`, `i18n-en.js`
- Create: `tests/home.spec.js`, `tests/screenshots.spec.js` (writes PNGs to `test-results/screens/` for the owner's review; it is not a gate)

**Interfaces:**
- Produces: four `<a class="device-card" data-home-device="keyboard|mouse|headphones|webcam">`. Each card has a `<h2>` name in display type, `<p data-home-status>`, and an inline SVG thumbnail (a simplified keyboard, the office mouse outline, the headphones from `headphones.html`, a webcam).
- `updateHomeStatus()`:
  - **Keyboard:** `navigator.hid.getDevices()` filtered to `vendorId === 0x046d`. A `productName` matching `/G515/i` gives "Разрешена · свързва се автоматично".
  - **Mouse:** any other Logitech device gives the same text.
  - **Headphones:** `navigator.serial.getPorts()` with the Sony V2 service gives the same text.
  - Otherwise "Не е свързана". The webcam shows "Камера".
  - Missing APIs mean "Не е свързана" and no error.

- [ ] **Step 1: Write failing tests** in `tests/home.spec.js`:
  - `cards show names and statuses`: with the G515 mock granted (`sessionStorage` grant set), the keyboard card status is "Разрешена · свързва се автоматично" and the mouse card shows "Не е свързана".
  - `cards link to pages`.
  - `two columns at 1024, one at 375`.
- [ ] **Step 2: Run** `npx playwright test tests/home.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the cards and `updateHomeStatus()`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS for all suites, including `i18n.spec.js` and `layout.spec.js` across all pages. Then run `npx playwright test tests/screenshots.spec.js` to produce screenshots at 375/768/1024/1440.
- [ ] **Step 5: Commit** `feat: G HUB-style home page`, then open the PR.
