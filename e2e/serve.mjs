#!/usr/bin/env node
// Everything the end-to-end tests need, from a clean slate (Playwright starts this as its web
// server, see playwright.config.ts):
//   1. reset the local Supabase database (`npm run db:start` must already be running)
//   2. load her menu with the seed script
//   3. move the two seeded drops around today's date, so the tests work on any day:
//      Wednesday open now, Christmas Eve as a draft the test opens from the dashboard;
//      the bread bowl gets a limit of 1 for the sold-out test
//   4. start the stand-ins for Stripe, Resend and Twilio (test mode only, nothing leaves the machine)
//   5. build the site with those settings and start it on E2E_PORT
import { execFileSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const PORT = process.env.E2E_PORT || "3100";
const FAKE_PORT = process.env.E2E_FAKE_PORT || "12112";
const APP = `http://127.0.0.1:${PORT}`;
const FAKE = `http://127.0.0.1:${FAKE_PORT}`;
const WEBHOOK_SECRET = "whsec_test_e2e";

const run = (cmd, args, env = process.env) =>
  execFileSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"], env });

console.log("e2e: resetting the local database…");
run("npx", ["supabase", "db", "reset"]);
console.log("e2e: seeding her menu…");
run("node", ["--experimental-strip-types", "--no-warnings", "scripts/seed-ovenbell.mts"]);

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const day = 86_400_000;
const at = (ms) => new Date(Date.now() + ms).toISOString();
const easternDate = (ms) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(Date.now() + ms));
const must = ({ error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};
must(
  await sb
    .from("drops")
    .update({ status: "open", opens_at: at(-day), closes_at: at(2 * day), pickup_date: easternDate(3 * day) })
    .eq("slug", "wednesday-2026-12-09"),
  "wednesday drop",
);
must(
  await sb
    .from("drops")
    .update({
      status: "draft",
      opens_at: at(-day),
      closes_at: at(6 * day),
      pickup_date: easternDate(8 * day),
    })
    .eq("slug", "christmas-eve-2026"),
  "christmas drop",
);
const { data: wed } = await sb.from("drops").select("id").eq("slug", "wednesday-2026-12-09").single();
const { data: bowl } = await sb.from("products").select("id").eq("slug", "sourdough-bread-bowl").single();
must(
  await sb.from("drop_items").update({ max_qty: 1 }).eq("drop_id", wed.id).eq("product_id", bowl.id),
  "bread bowl limit",
);

const env = {
  ...process.env,
  NODE_ENV: "production",
  STRIPE_SECRET_KEY: "sk_test_e2e",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_API_BASE: FAKE,
  RESEND_API_KEY: "re_test_e2e",
  RESEND_BASE_URL: FAKE,
  RESEND_FROM: "Pearl Bakery <orders@example.test>",
  TWILIO_ACCOUNT_SID: "ACtest",
  TWILIO_AUTH_TOKEN: "twilio_test_token",
  TWILIO_FROM: "+14435550199",
  TWILIO_API_BASE: FAKE,
  CRON_SECRET: "cron_test_e2e",
  ALLOW_TEST_CLOCK: "yes",
};
delete env.NEXT_PUBLIC_SITE_URL;

const children = [];
const stop = () => children.forEach((c) => c.kill("SIGTERM"));
process.on("SIGTERM", () => (stop(), process.exit(0)));
process.on("SIGINT", () => (stop(), process.exit(0)));

children.push(
  spawn("node", ["scripts/fake-services.mjs"], {
    stdio: "inherit",
    env: { ...env, FAKE_STRIPE_PORT: FAKE_PORT, APP_URL: APP, STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET },
  }),
);

console.log("e2e: building…");
rmSync(".next/cache/fetch-cache", { recursive: true, force: true }); // no shop data from an earlier build
run("npx", ["next", "build"], env);
console.log(`e2e: starting on ${APP}`);
children.push(spawn("npx", ["next", "start", "-p", PORT, "-H", "127.0.0.1"], { stdio: "inherit", env }));
