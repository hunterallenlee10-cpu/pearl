import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { FAKE } from "../playwright.config";

// The whole story, in order: she opens a second drop, a customer orders from both and pays by
// card, she sees the orders and the bake list, marks one picked up, cancels the other with a
// refund; a limited item can't be over-bought; the public key can't read anyone's details; the
// dashboard passes axe.

test.describe.configure({ mode: "serial" });

const MAILPIT = "http://127.0.0.1:54324";
const ADMIN = "admin@example.test";
const CUSTOMER = { name: "Erin Example", email: "erin.e2e@example.test" };
const WED = "#drop-wednesday-2026-12-09";
const XMAS = "#drop-christmas-eve-2026";

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

type State = Awaited<ReturnType<BrowserContext["storageState"]>>;
let adminState: State;

async function admin(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ storageState: adminState, reducedMotion: "reduce" });
  return ctx.newPage();
}

async function signInCode(since: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${ADMIN}`)}`).then((x) =>
      x.json(),
    );
    const m = r.messages?.[0];
    if (m && Date.parse(m.Created) >= since - 2000) {
      const full = await fetch(`${MAILPIT}/api/v1/message/${m.ID}`).then((x) => x.json());
      const code = String(full.Text || full.HTML).match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("No sign-in email arrived in Mailpit");
}

const fakeState = () =>
  fetch(`${FAKE}/_state`).then((r) => r.json()) as Promise<{
    refunds: { amount: number; payment_intent: string }[];
    emails: { to: string | string[]; subject: string; attachments: string[] }[];
  }>;

async function ordersOf(email: string) {
  const { data: c } = await service.from("customers").select("id").eq("email", email).single();
  const { data, error } = await service
    .from("orders")
    .select("id, number, status, total_cents, refunded_cents, drop:drops (slug, pickup_date)")
    .eq("customer_id", c!.id)
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as unknown as {
    id: string;
    number: string;
    status: string;
    total_cents: number;
    refunded_cents: number;
    drop: { slug: string; pickup_date: string };
  }[];
}

/** Fill in the details step and get to payment. */
async function details(page: Page, who: { name: string; email: string }) {
  await page.goto("/pre-order/checkout");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(who.name);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(who.email);
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByRole("heading", { name: "Payment" })).toBeVisible();
  const noTip = page.getByLabel("No tip");
  if (await noTip.count()) await noTip.check({ force: true }); // the radio is visually hidden inside its pill
}

test("the owner signs in with the code from her email", async ({ page, context }) => {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE" });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  const since = Date.now();
  await page.getByLabel("Your email").fill(ADMIN);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("6-digit code").fill(await signInCode(since));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  adminState = await context.storageState();
});

test("she opens the Christmas Eve drop from the dashboard", async ({ browser }) => {
  const page = await admin(browser);
  await page.goto("/admin/drops");
  await page
    .getByRole("link", { name: /Christmas Eve pre order pick up/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Open now" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Customers can order now/ })).toBeVisible();
});

test("a customer orders from two drops with options and pays by card", async ({ page }) => {
  await page.goto("/order");
  await expect(page).toHaveURL(/\/pre-order$/);
  const wed = page.locator(WED);
  const sheet = page.getByRole("dialog");

  await wed.getByRole("link", { name: /Choose options .* for Organic sourdough sandwich bread/ }).click();
  await sheet.getByLabel(/Cinnamon swirl/).check();
  await sheet.getByRole("button", { name: "One more Organic sourdough sandwich bread" }).click();
  await sheet.getByRole("button", { name: "Add to basket · $24.00" }).click();
  await sheet.getByRole("button", { name: "Keep shopping" }).click();

  await wed.getByRole("link", { name: /Choose options .* for Classic Sourdough/ }).click();
  await sheet.getByLabel(/Loaf shape/).check();
  await sheet.getByRole("button", { name: "Add to basket · $10.00" }).click();
  await sheet.getByRole("button", { name: "Keep shopping" }).click();

  const xmas = page.locator(XMAS);
  await expect(async () => {
    if (!(await xmas.count())) await page.reload(); // the shop refreshes right after she opens a drop
    await expect(xmas).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await xmas.getByRole("button", { name: /Brown butter chocolate chip cookies to your basket/ }).click();

  await page.evaluate(() => window.scrollTo(0, 0)); // the nav tucks away while scrolling down
  await page
    .getByRole("button", { name: /^Basket/ })
    .first()
    .click();
  const basket = page.getByRole("dialog", { name: "Your basket" });
  await expect(basket.getByText("across 2 baskets")).toBeVisible();
  await basket.getByRole("link", { name: /Continue · \$64\.00/ }).click();

  await details(page, CUSTOMER);
  await page.getByRole("button", { name: "Pay $64.00 securely" }).click();

  // Stripe's hosted page (the local test-mode stand-in), card 4242 4242 4242 4242
  await expect(page.getByRole("heading", { name: "Pay $64.00" })).toBeVisible();
  await page.getByRole("button", { name: "Pay $64.00" }).click();

  await expect(page).toHaveURL(/\/pre-order\/thanks\?ref=/);
  await expect(page.getByText("Confirmed").first()).toBeVisible();
  await expect(page.getByText(/Wednesday pre-order/).first()).toBeVisible();
  await expect(page.getByText(/Christmas Eve pre order pick up/).first()).toBeVisible();

  const orders = await ordersOf(CUSTOMER.email);
  expect(orders.map((o) => [o.drop.slug, o.status, o.total_cents])).toEqual([
    ["wednesday-2026-12-09", "paid", 3400],
    ["christmas-eve-2026", "paid", 3000],
  ]);
  await expect(async () => {
    const mail = (await fakeState()).emails.find((e) => [e.to].flat().includes(CUSTOMER.email));
    expect(mail?.attachments).toHaveLength(2); // one calendar file per pickup
  }).toPass({ timeout: 10_000 });
});

test("she sees both orders, the bake list adds up, one is picked up, the other cancelled and refunded", async ({
  browser,
}) => {
  const [wedOrder, xmasOrder] = await ordersOf(CUSTOMER.email);
  const page = await admin(browser);

  await page.goto(`/admin/orders?q=${encodeURIComponent("Erin")}`);
  await expect(page.getByText(wedOrder.number).first()).toBeVisible();
  await expect(page.getByText(xmasOrder.number).first()).toBeVisible();

  await page.goto(`/admin/bake?date=${wedOrder.drop.pickup_date}`);
  const list = page.locator("article");
  const line = (name: string) => list.locator("li").filter({ hasText: name });
  await expect(line("Organic sourdough sandwich bread")).toHaveText(
    /^\s*2\s*Organic sourdough sandwich bread\s*cinnamon swirl: 2/i,
  );
  await expect(line("Classic Sourdough")).toHaveText(/^\s*1\s*Classic Sourdough\s*loaf shape: 1/i);
  await expect(list).toContainText("1 order · 3 items");

  await page.goto(`/admin/orders/${wedOrder.id}`);
  await page.getByRole("button", { name: "Mark picked up" }).click();
  await expect(page.getByRole("button", { name: "Undo picked up" })).toBeVisible();

  await page.goto(`/admin/orders/${xmasOrder.id}`);
  await page.getByRole("button", { name: "Cancel and refund" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByRole("status").filter({ hasText: /refunded \$30\.00/ })).toBeVisible();

  const after = await ordersOf(CUSTOMER.email);
  expect(after.map((o) => [o.status, o.refunded_cents])).toEqual([
    ["picked_up", 0],
    ["refunded", 3000],
  ]);
  expect((await fakeState()).refunds.map((r) => r.amount)).toContain(3000);
});

test("a limited item can't be over-bought", async ({ browser }) => {
  // The bread bowl has a limit of 1 (see e2e/serve.mjs). Two people put it in their baskets.
  const ctxA = await browser.newContext({ reducedMotion: "reduce" });
  const ctxB = await browser.newContext({ reducedMotion: "reduce" });
  const [a, b] = [await ctxA.newPage(), await ctxB.newPage()];
  for (const p of [a, b]) {
    await p.goto("/pre-order");
    await p
      .locator(WED)
      .getByRole("button", { name: /Sourdough bread bowl to your basket/ })
      .click();
    await expect(
      p.locator(WED).getByRole("button", { name: "One more Sourdough bread bowl" }),
    ).toBeDisabled();
  }
  await details(a, { name: "Ann First", email: "ann.e2e@example.test" });
  await details(b, { name: "Ben Second", email: "ben.e2e@example.test" });

  await b.getByRole("button", { name: "Pay $6.00 securely" }).click();
  await b.getByRole("button", { name: "Pay $6.00" }).click();
  await expect(b).toHaveURL(/\/pre-order\/thanks/);

  await a.getByRole("button", { name: "Pay $6.00 securely" }).click();
  await expect(a.getByRole("alert").filter({ hasText: "Sourdough bread bowl just sold out" })).toBeVisible();
  await expect(a).toHaveURL(/\/pre-order\/checkout/);

  const { count } = await service
    .from("orders")
    .select("id, customer:customers!inner (email)", { count: "exact", head: true })
    .eq("customer.email", "ann.e2e@example.test");
  expect(count).toBe(0);

  const c = await browser.newPage();
  await expect(async () => {
    await c.goto("/pre-order");
    await expect(c.locator(WED).getByText("Sold out").first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
});

test("the public key can't read orders or customers", async () => {
  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false },
    },
  );
  for (const table of [
    "orders",
    "order_items",
    "customers",
    "consent_events",
    "checkout_groups",
    "messages",
    "quote_requests",
  ]) {
    const { count: real } = await service.from(table).select("*", { count: "exact", head: true });
    const { data, error } = await anon.from(table).select("*").limit(5);
    expect(error || (data ?? []).length === 0, `${table} readable with the anon key`).toBeTruthy();
    if (["orders", "order_items", "customers"].includes(table)) expect(real).toBeGreaterThan(0);
  }
  const { error } = await anon.from("customers").insert({ email: "sneaky@example.test", name: "x" });
  expect(error).toBeTruthy();
});

test("every dashboard page passes axe with no serious issues", async ({ browser }) => {
  const page = await admin(browser);
  await page.setViewportSize({ width: 390, height: 844 });
  const [order] = await ordersOf(CUSTOMER.email);
  const { data: drop } = await service.from("drops").select("id").eq("slug", "christmas-eve-2026").single();
  const { data: product } = await service.from("products").select("id").limit(1).single();
  const { data: person } = await service.from("customers").select("id").limit(1).single();
  const pages = [
    "/admin",
    "/admin/drops",
    "/admin/drops/new",
    `/admin/drops/${drop!.id}`,
    `/admin/drops/${drop!.id}/preview`,
    "/admin/orders",
    `/admin/orders/${order.id}`,
    "/admin/bake",
    "/admin/bake?view=packing",
    "/admin/menu",
    `/admin/menu/${product!.id}`,
    "/admin/people",
    `/admin/people/${person!.id}`,
    "/admin/people/import",
    "/admin/quotes",
    "/admin/settings",
  ];
  const problems: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const r = await new AxeBuilder({ page: page as never }) // axe ships its own Playwright types
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    for (const v of r.violations.filter((v) => v.impact === "serious" || v.impact === "critical"))
      problems.push(
        `${path}: ${v.id} ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n")[1] ?? ""}`).join(" | ")}`,
      );
  }
  expect(problems).toEqual([]);
});
