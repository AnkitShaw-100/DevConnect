import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

// End-to-end tests run against a production build, the same code users get.
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.mjs",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Per-test cap. The default 30s is too tight on this slow-disk dev machine
  // under parallel load (whole tests, not single assertions, were hitting 30s);
  // 60s gives honest headroom without hiding a genuine hang. Fast CI runners
  // never approach it.
  timeout: 60_000,
  // One local retry absorbs transient flakes on this slow-disk dev machine
  // (client-side navigations occasionally blow a 5s assertion under load). A
  // real failure still fails both attempts; CI retries twice.
  retries: process.env.CI ? 2 : 1,
  // Per-assertion wait. The default 5s is too short for a client-side
  // navigation to settle on this machine under parallel load (toHaveURL /
  // toHaveText were the remaining flakes); 15s waits longer for the SAME
  // condition without changing what is asserted.
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
      testIgnore: /mobile\.spec/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testMatch: /mobile\.spec/,
    },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
  },
});
