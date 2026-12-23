// @ts-check
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  // The service worker would answer requests before the fakes could, so only app.spec.js (which tests it) turns it on
  use: { baseURL: "http://localhost:4173", serviceWorkers: "block", trace: "retain-on-failure", screenshot: "only-on-failure" },
  // Visual baselines live next to the visual tests, one set (made in Playwright's Docker image, see visual.yml)
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  // Strict on purpose: rendering is identical inside the Docker image, so tiny colour or layout shifts are real.
  // (A looser 1% budget let a deliberate accent-colour change through; see the canary note in tests/README.md.)
  expect: { toHaveScreenshot: { threshold: 0.05, maxDiffPixels: 100 } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
    // Run on its own (npm run test:visual), only inside Playwright's Docker image so rendering is identical each time
    { name: "visual", testDir: "./visual", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: { command: "node serve.js", url: "http://localhost:4173/index.html", reuseExistingServer: !process.env.CI },
});
