import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // The tests share one player, so they run in order.
  workers: 1,
  use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5173' },
  webServer: { command: 'npx vite', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
});
