import crypto from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Browser end-to-end tests against a production build (`next start`) on a LOCAL database.
// `next start` would otherwise read .env.production, so the server gets every setting it needs explicitly below
// (process env beats .env files), and the run refuses to start against anything but a local database.
try { process.loadEnvFile(); } catch {} // never overrides variables already set
const db = process.env.DATABASE_URL ?? "";
if (!["localhost", "127.0.0.1", "::1"].includes((() => { try { return new URL(db).hostname; } catch { return ""; } })())) {
  throw new Error("E2E tests only run against a local DATABASE_URL.");
}

const PORT = 3200;
export const BASE_URL = `http://localhost:${PORT}`;
// Production mode requires a real key. Use the one local development derives, so data already in the local
// database (written by `npm run dev`) still decrypts. Never a production key.
const devKey = crypto.createHash("sha256").update(Buffer.from("Y29ydGV4LWxvY2FsLWRldi1rZXktbm90LWEtc2VjcmV0", "base64")).digest("base64");

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // One `next start` process does all the bcrypt work for every worker; more than a few starve its event loop.
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 45_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Skips the WebGL backdrop (scene-mount.tsx). CI has no GPU: rendered in software it stalls every page, and it
    // only stayed off before because 2-core runners fell under the weak-device check.
    reducedMotion: "reduce",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 740 } }, testMatch: /smoke\.spec\.ts/ }, // narrowest common phone
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 } }, testMatch: /smoke\.spec\.ts/ },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `${BASE_URL}/api/health`,
    // Always our own server: a reused one may lack the test settings below (stub, keys) and fail confusingly.
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATABASE_URL: db,
      APP_URL: BASE_URL,
      DATA_ENCRYPTION_KEY: devKey,
      OAUTH_TEST_STUB: "1",
      GOOGLE_CLIENT_ID: "e2e-google",
      GOOGLE_CLIENT_SECRET: "e2e",
      GITHUB_CLIENT_ID: "e2e-github",
      GITHUB_CLIENT_SECRET: "e2e",
      SMTP_HOST: "",
    },
  },
});
