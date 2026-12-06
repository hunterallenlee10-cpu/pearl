#!/usr/bin/env node
// Content and safety audit, part of `npm run check`.
//
// Static (always):
//   - the seeded menu matches the facts ledger in BUILD-SPEC.md section 3 (names, prices, wording, allergens)
//   - the footer still reads "Built and operated by Lee Enterprises Unlimited."
//   - no live Stripe secret key anywhere in the repo
//   - row level security is enabled on every table the migrations create
//   - every phone number and email address in the source matches business.ts
// Crawl (skipped with --quick; uses CHECK_URL if set, otherwise builds and starts the site):
//   - exactly one <h1> per page, no broken internal links, every <img> has alt text and dimensions
//   - no "[CONFIRM" text, em dashes or double hyphens in what visitors see
//   - phone and email shown on the site match business.ts

import { readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import net from "node:net";
import { shopDrops, shopProducts } from "../src/content/shop-menu.ts";
import { business } from "../src/content/business.ts";

const quick = process.argv.includes("--quick");
const failures: string[] = [];
const fail = (area: string, msg: string) => failures.push(`${area}: ${msg}`);
let passes = 0;
const pass = () => passes++;

// ── 0. Footer credit stays exactly as Hunter wrote it ────────────────────────
{
  const footer = readFileSync("src/components/nav/SiteFooter.tsx", "utf8");
  if (
    !/Built and operated by\{" "\}\s*<a href="https:\/\/leeenterprisesunlimited\.com"[^>]*>\s*Lee Enterprises Unlimited\s*<\/a>/.test(
      footer,
    )
  )
    fail("footer", 'credit must read "Built and operated by Lee Enterprises Unlimited."');
  else if (/Concept preview/i.test(footer)) fail("footer", 'footer must not say "Concept preview"');
  else pass();
}

// ── 0b. Emails and texts: no em dashes or double hyphens in anything customers receive ──
{
  const files = [
    "src/lib/email/templates.ts",
    "src/lib/contact.ts",
    "src/lib/notifications.ts",
    "src/app/api/twilio/inbound/route.ts",
  ];
  let bad = 0;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    // string literals only (quotes and template strings)
    for (const lit of src.match(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g) ?? []) {
      if (
        lit.includes("\u2014") ||
        lit.includes("—") ||
        / -- |--[a-z ]/i.test(lit.replace(/<!--|-->/g, ""))
      ) {
        fail("copy", `${f}: dash in ${lit.slice(0, 80)}`);
        bad++;
      }
    }
  }
  if (!bad) pass();
}

// ── 1. Seed vs the facts ledger ──────────────────────────────────────────────
{
  const spec = readFileSync("BUILD-SPEC.md", "utf8");
  const s3 = spec.slice(spec.indexOf("## 3. Facts ledger"), spec.indexOf("## 4."));
  const section = (from: string, to: string) => s3.slice(s3.indexOf(from), s3.indexOf(to));
  const rows = (block: string) =>
    block
      .split("\n")
      .filter((l) => l.startsWith("| ") && !l.startsWith("| Item") && !l.startsWith("|---"))
      .map((l) =>
        l
          .split("|")
          .slice(1, -1)
          .map((c) => c.trim()),
      );
  const money = (s: string) => Math.round(parseFloat(s.replace("$", "")) * 100);
  const allergens = (s: string) =>
    s.startsWith("Contains ")
      ? s
          .slice(9)
          .split(/,\s*/)
          .map((a) => a.trim().toLowerCase())
      : null;
  const ledger = {
    "wednesday-2026-12-09": rows(section("**Drop 1", "**Drop 2")).map(([name, price, desc, , allerg]) => ({
      name,
      price: money(price),
      desc: desc === "none on card" ? "" : desc,
      allergens: allergens(allerg),
    })),
    "christmas-eve-2026": rows(section("**Drop 2", "Keep her spelling")).map(
      ([name, price, desc, , allerg]) => ({
        name,
        price: money(price),
        desc,
        allergens: allergens(allerg),
      }),
    ),
  } as const;

  for (const [slug, expected] of Object.entries(ledger)) {
    const drop = shopDrops.find((d) => d.slug === slug);
    if (!drop) {
      fail("seed", `drop ${slug} missing`);
      continue;
    }
    if (drop.items.length !== expected.length)
      fail("seed", `${slug} has ${drop.items.length} items, the ledger has ${expected.length}`);
    expected.forEach((e, i) => {
      const p = shopProducts.find((x) => x.slug === drop.items[i]?.slug);
      if (!p) return fail("seed", `${slug} item ${i + 1} (${e.name}) missing`);
      if (p.name !== e.name) fail("seed", `${slug} item ${i + 1}: "${p.name}" should be "${e.name}"`);
      else pass();
      if (p.basePriceCents !== e.price)
        fail("seed", `${e.name}: ${p.basePriceCents}¢, ledger says ${e.price}¢`);
      else pass();
      if (p.description !== e.desc)
        fail("seed", `${e.name}: description "${p.description}" should be "${e.desc}"`);
      else pass();
      if (JSON.stringify(p.allergens) !== JSON.stringify(e.allergens))
        fail(
          "seed",
          `${e.name}: allergens ${JSON.stringify(p.allergens)}, ledger ${JSON.stringify(e.allergens)}`,
        );
      else pass();
    });
  }
  // options and drop facts from the ledger
  const bread = shopProducts.find((p) => p.slug === "organic-sourdough-sandwich-bread");
  const swirl = bread?.options?.find((o) => o.label === "Cinnamon swirl");
  if (swirl?.priceDeltaCents !== 100) fail("seed", "Cinnamon swirl must be +$1");
  const loaf = shopProducts
    .find((p) => p.slug === "classic-sourdough")
    ?.options?.find((o) => o.label === "Loaf shape");
  if (loaf?.priceDeltaCents !== 0 || loaf.helpText !== "Baked in a loaf shape vs. traditional boule shape")
    fail("seed", "Loaf shape must be free with her wording");
  const wed = shopDrops.find((d) => d.slug === "wednesday-2026-12-09")!;
  if (
    wed.closesAt !== "2026-12-07T23:59:59-05:00" ||
    wed.pickupWindowStart !== "07:00" ||
    wed.pickupWindowEnd !== "19:00"
  )
    fail("seed", "Wednesday drop times differ from the ledger (Mon 11:59 PM, Wed 7 AM to 7 PM)");
  const xmas = shopDrops.find((d) => d.slug === "christmas-eve-2026")!;
  if (
    xmas.closesAt !== "2026-12-20T23:59:59-05:00" ||
    xmas.pickupDate !== "2026-12-24" ||
    xmas.status !== "draft"
  )
    fail("seed", "Christmas Eve drop must close Dec 20 11:59 PM, pick up Dec 24, seeded as draft");
  if (xmas.pickupWindowStart !== null)
    fail("seed", "Christmas Eve pickup hours are unconfirmed and must stay unset");
  for (const p of shopProducts)
    if (["hot-chocolate-cake", "ten-inch-cookie-cake"].includes(p.slug) && p.photos.length)
      fail("photos", `${p.name}: her listing photo was not hers; it must use the placeholder`);
  pass();
}

// ── 2. Repo-wide text scans ──────────────────────────────────────────────────
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => f && !f.startsWith("public/") && !f.endsWith("package-lock.json"))
  .filter((f) => {
    try {
      return statSync(f).isFile() && statSync(f).size < 2_000_000;
    } catch {
      return false;
    }
  });
const LIVE = ["sk", "live"].join("_") + "_";
for (const f of files) {
  const text = readFileSync(f, "utf8");
  if (new RegExp(`${LIVE}[A-Za-z0-9]{8,}`).test(text))
    fail("secrets", `${f} contains a live Stripe secret key`);
}
pass();

// phone numbers and addresses in source that a visitor could see
{
  const phoneRe = /\(\d{3}\)\s?\d{3}-\d{4}/g;
  const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const okEmails = new Set([business.email, "noreply@anthropic.com"]);
  for (const f of files.filter((f) => /^src\/.*\.(tsx?|mts)$/.test(f) && !f.includes(".test."))) {
    const text = readFileSync(f, "utf8");
    for (const m of text.match(phoneRe) ?? [])
      if (m.replace(/\s/g, "") !== business.phone.replace(/\s/g, "")) fail("contact", `${f}: phone ${m}`);
    for (const m of text.match(emailRe) ?? []) {
      if (okEmails.has(m) || /@(example\.(com|test)|resend\.dev)$/.test(m)) continue;
      fail("contact", `${f}: email ${m} doesn't match business.ts`);
    }
  }
  pass();
}

// ── 3. RLS on every table ────────────────────────────────────────────────────
{
  const dir = "supabase/migrations";
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(path.join(dir, f), "utf8"))
    .join("\n");
  const tables = [...sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)/gi)].map(
    (m) => m[1],
  );
  const loop = [...sql.matchAll(/foreach t in array array\[([^\]]+)\]/gi)].flatMap((m) =>
    [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]),
  );
  const direct = [...sql.matchAll(/alter table (?:public\.)?([a-z_]+) enable row level security/gi)].map(
    (m) => m[1],
  );
  const covered = new Set([...loop, ...direct]);
  for (const t of tables) if (!covered.has(t)) fail("rls", `table ${t} has no "enable row level security"`);
  if (!tables.length) fail("rls", "no tables found in migrations");
  console.log(
    `RLS: ${tables.length} tables, all with row level security: ${tables.every((t) => covered.has(t))}`,
  );
  pass();
}

// ── 4. Crawl the built site ──────────────────────────────────────────────────
async function freePort(): Promise<number> {
  return new Promise((res) => {
    const s = net.createServer().listen(0, () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => res(p));
    });
  });
}

const START_PAGES = [
  "/",
  "/menu",
  "/pre-order",
  "/visit",
  "/story",
  "/privacy",
  "/preferences",
  "/pre-order/checkout",
  "/admin/login",
];

function visibleText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<template[\s\S]*?<\/template>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
}

async function crawl(base: string) {
  const seen = new Set<string>();
  const queue = [...START_PAGES];
  const linkStatus = new Map<string, number>();
  while (queue.length) {
    const p = queue.shift()!;
    if (seen.has(p)) continue;
    seen.add(p);
    const res = await fetch(base + p, { redirect: "follow" });
    if (res.status >= 400) {
      fail("links", `${p} returned ${res.status}`);
      continue;
    }
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) continue;
    const html = await res.text();
    const page = new URL(res.url).pathname;

    const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
    if (h1 !== 1) fail("h1", `${page} has ${h1} <h1> elements`);

    for (const img of html.match(/<img\b[^>]*>/g) ?? []) {
      if (!/\salt="/.test(img)) fail("images", `${page}: <img> without alt: ${img.slice(0, 120)}`);
      const sized =
        (/\swidth="\d+"/.test(img) && /\sheight="\d+"/.test(img)) ||
        /data-nimg="fill"/.test(img) ||
        // fill images sized by their container (the site's <Img fill>)
        /style="position:absolute;height:100%;width:100%/.test(img);
      if (!sized) fail("images", `${page}: <img> without dimensions: ${img.slice(0, 120)}`);
    }

    const noScripts = html.replace(/<script[\s\S]*?<\/script>/gi, "");
    if (noScripts.includes("[CONFIRM")) fail("confirm", `${page} shows "[CONFIRM" to visitors`);
    const text = visibleText(html)
      // an existing quote attribution on the homepage uses a typographic dash before the name
      .replace(/— (?=[A-Z][a-z]+)/g, "");
    if (/—/.test(text))
      fail(
        "dashes",
        `${page}: em dash in "${text.slice(Math.max(0, text.indexOf("—") - 50), text.indexOf("—") + 30)}"`,
      );
    if (/(^|[^-!<])--(?![->])/.test(text)) {
      const i = text.search(/(^|[^-!<])--(?![->])/);
      fail("dashes", `${page}: double hyphen in "${text.slice(Math.max(0, i - 40), i + 30)}"`);
    }
    for (const m of text.match(/\(\d{3}\)\s?\d{3}-\d{4}/g) ?? [])
      if (m.replace(/\s/g, "") !== business.phone.replace(/\s/g, "")) fail("contact", `${page}: phone ${m}`);
    for (const m of text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [])
      if (m !== business.email) fail("contact", `${page}: email ${m}`);

    for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
      const href = m[1].replace(/&amp;/g, "&");
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      const u = new URL(href, base);
      const pathOnly = u.pathname;
      if (pathOnly.startsWith("/admin") && pathOnly !== "/admin/login") continue; // behind login
      if (!linkStatus.has(pathOnly)) {
        const r = await fetch(base + pathOnly, { redirect: "follow" });
        linkStatus.set(pathOnly, r.status);
        if (r.status >= 400) fail("links", `${page} links to ${pathOnly} (${r.status})`);
        else if ((r.headers.get("content-type") ?? "").includes("text/html") && !seen.has(pathOnly))
          queue.push(pathOnly);
      }
    }
    pass();
  }
  console.log(`Crawled ${seen.size} pages, checked ${linkStatus.size} internal links.`);

  // wiring: the short link, the dashboard kept out of search, robots
  const order = await fetch(base + "/order", { redirect: "manual" });
  if (order.status !== 308 || !order.headers.get("location")?.endsWith("/pre-order"))
    fail("wiring", `/order should permanently redirect to /pre-order (got ${order.status})`);
  else pass();
  const login = await fetch(base + "/admin/login");
  const loginHtml = await login.text();
  if (
    !/noindex/.test(login.headers.get("x-robots-tag") ?? "") ||
    !/<meta name="robots" content="noindex/.test(loginHtml)
  )
    fail("wiring", "/admin/login must send noindex (header and meta)");
  else pass();
  const dash = await fetch(base + "/admin", { redirect: "manual" });
  if (dash.status < 300 || dash.status >= 400 || !dash.headers.get("location")?.includes("/admin/login"))
    fail("wiring", `/admin without signing in should go to /admin/login (got ${dash.status})`);
  else pass();
  const robots = await (await fetch(base + "/robots.txt")).text();
  const launchedSite = Boolean(process.env.NEXT_PUBLIC_SITE_URL);
  const robotsOk = launchedSite
    ? ["/admin", "/preferences", "/pre-order/checkout", "/pre-order/thanks"].every((p) =>
        robots.includes(`Disallow: ${p}`),
      )
    : /Disallow: \/\s*$/m.test(robots);
  if (!robotsOk) fail("wiring", `robots.txt is missing a rule:\n${robots}`);
  else pass();
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  for (const p of ["/admin", "/preferences", "/pre-order/checkout", "/pre-order/thanks"])
    if (sitemap.includes(`${p}<`)) fail("wiring", `sitemap.xml lists ${p}`);
  pass();
}

if (!quick) {
  let base = process.env.CHECK_URL?.replace(/\/$/, "");
  let server: ReturnType<typeof spawn> | null = null;
  if (!base) {
    console.log("Building the site for the crawl…");
    execFileSync("npx", ["next", "build"], { stdio: ["ignore", "ignore", "inherit"] });
    const port = await freePort();
    server = spawn("npx", ["next", "start", "-p", String(port)], { stdio: "ignore", detached: true });
    base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(base)).ok) break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  try {
    await crawl(base);
  } finally {
    if (server?.pid) process.kill(-server.pid);
  }
} else {
  console.log("Crawl skipped (--quick).");
}

if (failures.length) {
  console.log(`\n${failures.length} audit failure(s):`);
  for (const f of failures) console.log(`  ✘ ${f}`);
  process.exit(1);
}
console.log(`Audit: ${passes} checks passed, 0 failures.`);
