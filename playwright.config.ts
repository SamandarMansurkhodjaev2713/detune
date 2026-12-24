import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 5202);

export default defineConfig({
  testDir: 'tests',
  // on a hosted machine the parts of a run are cut by tests, not by files
  fullyParallel: Boolean(process.env.CI),
  // one browser at a time: several WebGL contexts at once measure the machine, not the page
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}/`, trace: 'off', screenshot: 'only-on-failure' },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chromium',
        launchOptions: {
          args: process.env.CI
            ? []
            : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
        },
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'phone', use: { ...devices['iPhone 13'] } },
  ],
});
