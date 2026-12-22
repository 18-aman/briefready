import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. They expect the backend on :8000 and the frontend on :3000:
 *   backend:  uvicorn main:app --port 8000
 *   frontend: npm run build && npm start
 * Set E2E_BASE_URL to test a deployed frontend instead.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
