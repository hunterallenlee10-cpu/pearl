import { defineConfig, devices } from "@playwright/test";

// the local Supabase URL and keys, for the tests that look in the database
try {
  process.loadEnvFile(".env.local");
} catch {
  // CI sets them in the environment
}

// End-to-end suite: `npm run db:start` once, then `npm run e2e`. The web server below resets and
// seeds the local database, starts the Stripe/Resend/Twilio stand-ins and builds the site.
const PORT = process.env.E2E_PORT || "3100";
export const FAKE = `http://127.0.0.1:${process.env.E2E_FAKE_PORT || "12112"}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node --env-file-if-exists=.env.local e2e/serve.mjs",
    url: `http://127.0.0.1:${PORT}/pre-order`,
    timeout: 600_000,
    reuseExistingServer: false,
    stdout: "pipe",
  },
});
