import type { PlaywrightTestConfig } from '@playwright/test';

// Playwright configuration for The Glass In Between browser E2E tests.
//
// Runs against:
//   - http://localhost:8080  (client static server, serves pre-built bundle)
//   - http://localhost:3000  (game server, Express + Socket.io)
//
// Both servers are started by the webServer command below via concurrently.
// The client static server (port 8080) is the port Playwright waits on and
// navigates to. The game server (port 3000) is started alongside it and
// receives the client's Socket.io connection.
const config: PlaywrightTestConfig = {
  testDir: './',
  testMatch: /.*\.spec\.ts$/,
  timeout: 30000,
  expect: {
    timeout: 10000,
  },
  use: {
    baseURL: 'http://localhost:8080',
    headless: true,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 10000,
    navigationTimeout: 30000,
    // Ignore certificate errors if running behind a proxy; harmless otherwise.
    ignoreHTTPSErrors: true,
  },
  webServer: {
    command:
      '(cd ../../../server && PORT=3000 npx tsx src/index.ts &) && node static-server.js',
    port: 8080,
    timeout: 180000,
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
    {
      name: 'firefox',
      use: { browserName: 'firefox' },
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit' },
    },
  ],
  reporter: 'list',
};

export default config;
