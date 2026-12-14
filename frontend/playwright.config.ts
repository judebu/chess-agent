import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHESS_CHROMIUM_PATH },
  },
  projects: [
    { name: "desktop", testMatch: /game\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    { command: "java -jar target/chess-api.jar", cwd: "../backend", url: "http://127.0.0.1:8080/api/health",
      reuseExistingServer: !process.env.CI },
    { command: "npm run start -- --hostname 127.0.0.1", url: baseURL, reuseExistingServer: !process.env.CI },
  ],
});
