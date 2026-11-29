import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests. Page mode runs against the demo build, as deployed (base
 * /dimensional-docs/); overlay and embedded run against the host fixture in
 * e2e/app. Everything runs with reduced motion so screenshots and timings
 * are stable, except `desktop-motion`, which repeats the page-mode suite
 * with motion on so the animated paths (glides, smooth jumps, reveals) are
 * exercised too.
 */
const DEMO_PORT = 4173;
const HOSTS_PORT = 4174;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  // Locally, more than this stalls whole batches of tests at once on a
  // machine with little memory to spare (WSL with 7 GB); CI picks its own.
  workers: process.env.CI ? undefined : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" },
  },
  use: {
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
    // The other engines run the behaviour suites; screenshots and axe stay
    // on Chromium, where the baselines and the contrast ratchet were made.
    {
      name: "firefox",
      testIgnore: ["**/visual.spec.ts", "**/a11y.spec.ts"],
      use: { ...devices["Desktop Firefox"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "webkit",
      testIgnore: ["**/visual.spec.ts", "**/a11y.spec.ts"],
      // WebKit stalls when several run at once on a loaded machine.
      workers: 2,
      use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "iphone",
      testIgnore: ["**/visual.spec.ts", "**/a11y.spec.ts"],
      // WebKit stalls when several run at once on a loaded machine.
      workers: 2,
      use: { ...devices["iPhone 14"] },
    },
    {
      name: "desktop-motion",
      testMatch: ["**/page.spec.ts", "**/overlay.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" },
    },
  ],
  webServer: [
    {
      command: `bun run demo:build && bunx vite preview --config demo/vite.config.ts --port ${DEMO_PORT} --strictPort`,
      url: `http://localhost:${DEMO_PORT}/dimensional-docs/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `bun run e2e:build && bunx vite preview --config e2e/app/vite.config.ts --port ${HOSTS_PORT} --strictPort`,
      url: `http://localhost:${HOSTS_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
