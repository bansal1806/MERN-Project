import { defineConfig, devices } from '@playwright/test';

const API_PORT = 5055;
const CLIENT_PORT = Number(process.env.E2E_CLIENT_PORT ?? 5173);

export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm --prefix ../server run e2e:server',
      env: { E2E_CLIENT_URL: `http://localhost:${CLIENT_PORT}` },
      url: `http://localhost:${API_PORT}/api/v1/health`,
      timeout: 180000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx vite --port ${CLIENT_PORT} --strictPort`,
      url: `http://localhost:${CLIENT_PORT}`,
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
      env: {
        VITE_API_URL: `http://localhost:${API_PORT}/api/v1`,
        VITE_SOCKET_URL: `http://localhost:${API_PORT}`,
      },
    },
  ],
});
