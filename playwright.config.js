// Браузърни тестове със симулирани устройства (tests/mocks). Пускат се с `npm test`.
// CHROMIUM_PATH може да посочи вече инсталиран Chromium, ако браузърът на Playwright липсва.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 60000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8080',
    browserName: 'chromium',
    locale: 'bg-BG',
    viewport: { width: 1280, height: 1000 },
    permissions: ['clipboard-read', 'clipboard-write'],
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
    }
  },
  webServer: {
    command: 'node tests/static-server.js',
    url: 'http://localhost:8080/index.html',
    reuseExistingServer: true
  }
});
