import { defineConfig } from '@playwright/test';

/**
 * Skryté akceptační testy – běží čistě proti REST API (openAPI.yaml).
 * Adresa API se nastavuje proměnnou API_URL (výchozí podle initial-prompt.md).
 */
export default defineConfig({
  testDir: './tests',
  globalSetup: './helpers/global-setup.ts',
  // Testy si zakládají vlastní akce, ale zátěžové testy by souběh zkresloval -> 1 worker.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: 'results/results.json' }],
    ['html', { outputFolder: 'results/html', open: 'never' }],
  ],
  projects: [
    { name: 'acceptance', testIgnore: /contract\.spec\.ts/ },
    { name: 'contract', testMatch: /contract\.spec\.ts/ },
  ],
});
