import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.spec.js",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:4173",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  webServer: {
    command: "npm run start",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
    timeout: 15_000
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
    ...(process.env.FOODLOG_TEST_WEBKIT === "1" ? [
      { name: "desktop-webkit", testMatch: ["**/menus-and-filters.e2e.spec.js", "**/segmented-pill.e2e.spec.js", "**/micro-motion.e2e.spec.js", "**/ux-standards-2026.e2e.spec.js", "**/desktop-browse.e2e.spec.js", "**/design4.e2e.spec.js"], use: { ...devices["Desktop Safari"] } },
      { name: "mobile-webkit", testMatch: ["**/menus-and-filters.e2e.spec.js", "**/segmented-pill.e2e.spec.js", "**/micro-motion.e2e.spec.js", "**/ux-standards-2026.e2e.spec.js", "**/design4.e2e.spec.js"], use: { ...devices["iPhone 13"] } }
    ] : [])
  ]
});
