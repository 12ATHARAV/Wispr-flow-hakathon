// E2E prerequisites: run `npm run build` first. Unless E2E_BASE_URL is set, Playwright starts the
// built server (apps/server/dist/index.js) on port 8090 in key-less fallback mode with a throwaway DATA_DIR.
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const externalBaseUrl = process.env.E2E_BASE_URL;
const port = "8090";
const baseURL = externalBaseUrl ?? `http://localhost:${port}`;
const dataDir = path.join(os.tmpdir(), `kaagaz-e2e-${randomBytes(6).toString("hex")}`);

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
    },
    {
      name: "mobile-360",
      use: {
        browserName: "chromium",
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "node apps/server/dist/index.js",
        url: `http://localhost:${port}/api/health`,
        reuseExistingServer: !isCI,
        timeout: 60_000,
        stdout: "ignore",
        stderr: "pipe",
        env: {
          PORT: port,
          DATA_DIR: dataDir,
          LLM_MODE: "fallback",
          GEMINI_API_KEY: "",
          RATE_LIMIT_MAX: "100000",
        },
      },
});
