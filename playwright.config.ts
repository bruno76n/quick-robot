import { defineConfig, devices } from '@playwright/test';

// Flows run against the real local server with the development seed (docs/14 §2). Each spec starts its own
// server on a free port with its own data folder, so they can restart it.
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  // Ronda 9 · phase 0: the pixel baselines of the screens that must never change live with the measures (e2e/ronda9-shots.spec.ts).
  expect: { timeout: 10_000, toHaveScreenshot: { pathTemplate: 'docs/mejoras/medidas-ronda9/base-png/{arg}{ext}' } },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  globalSetup: './e2e/support/global-setup.ts',
  use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, trace: 'off', locale: 'es-MX', timezoneId: 'America/Mexico_City' },
});
