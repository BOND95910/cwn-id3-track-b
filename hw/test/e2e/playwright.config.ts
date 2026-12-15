import { defineConfig } from '@playwright/test';

// PW_VIDEO=off  -> no video (D5 bug-hunt run)
// PW_JSON       -> JSON report path (default results.json)
// PW_OUTPUT_DIR -> where videos land (default test-results); a run cleans its own folder
const video = process.env.PW_VIDEO === 'off' ? 'off' : ({ mode: 'on', size: { width: 1280, height: 800 } } as const);

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 300_000,
  expect: { timeout: 10_000 },
  outputDir: process.env.PW_OUTPUT_DIR || 'test-results',
  reporter: [['list'], ['json', { outputFile: process.env.PW_JSON || 'results.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:3430',
    browserName: 'chromium',
    viewport: { width: 1280, height: 800 },
    video,
    trace: 'off',
    actionTimeout: 15_000,
  },
});
