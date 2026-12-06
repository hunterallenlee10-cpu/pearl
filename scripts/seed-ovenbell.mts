#!/usr/bin/env node
// Loads her current menu (src/content/shop-menu.ts) into the database: every product, option,
// price, description and allergen, the open Wednesday drop, the Christmas Eve drop (as a draft:
// those orders are being taken on her old page), and the weekly Wednesday template.
//
//   npm run seed:ovenbell            add anything missing, never overwrite her edits
//   npm run seed:ovenbell -- --reset overwrite products, options and drops with the file's values
//
// Needs NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY, read from the
// environment or .env.local. Everything it creates is marked "needs review" in the dashboard.

import { createClient } from "@supabase/supabase-js";
import { shopDrops, shopProducts, wednesdayTemplate, pickupPlace } from "../src/content/shop-menu.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see README).");
  process.exit(1);
}
const reset = process.argv.includes("--reset");
const address = "40960 Medley's Neck Rd, Leonardtown, MD 20650";
const sb = createClient(url, key, { auth: { persistSession: false } });

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) {
    console.error(`${what}: ${res.error.message}`);
    process.exit(1);
  }
  return res.data;
}

// ── products and options ──
const productRows = shopProducts.map((p, i) => ({
  slug: p.slug,
  name: p.name,
  description: p.description,
  base_price_cents: p.basePriceCents,
  allergens: p.allergens ?? [],
  allergens_confirmed: p.allergens !== null,
  photo_paths: p.photos.map((id) => `site:${id}`),
  photo_is_example: !!p.photoIsExample,
  photo_caption: p.photoCaption ?? null,
  needs_review: true,
  review_note: p.reviewNote ?? null,
  active: true,
  sort: i,
}));
check(
  await sb.from("products").upsert(productRows, { onConflict: "slug", ignoreDuplicates: !reset }),
  "products",
);
const products = check(await sb.from("products").select("id, slug"), "read products") as {
  id: string;
  slug: string;
}[];
const pid = (slug: string) => {
  const p = products.find((x) => x.slug === slug);
  if (!p) throw new Error(`missing product ${slug}`);
  return p.id;
};

const optionRows = shopProducts.flatMap((p) =>
  (p.options ?? []).map((o, i) => ({
    product_id: pid(p.slug),
    key: o.key,
    group_label: o.groupLabel,
    label: o.label,
    help_text: o.helpText ?? null,
    off_label: o.offLabel ?? null,
    price_delta_cents: o.priceDeltaCents,
    kind: o.kind,
    sort: i,
  })),
);
check(
  await sb
    .from("product_options")
    .upsert(optionRows, { onConflict: "product_id,key", ignoreDuplicates: !reset }),
  "product options",
);
const options = check(await sb.from("product_options").select("id, product_id, key"), "read options") as {
  id: string;
  product_id: string;
  key: string;
}[];
const oid = (slug: string, key: string) =>
  options.find((o) => o.product_id === pid(slug) && o.key === key)?.id;

// ── weekly template ──
const tpl = check(
  await sb
    .from("drop_templates")
    .upsert(
      {
        slug: wednesdayTemplate.slug,
        title: wednesdayTemplate.title,
        basket_label: wednesdayTemplate.basketLabel,
        pickup_weekday: wednesdayTemplate.pickupWeekday,
        pickup_window_start: wednesdayTemplate.pickupWindowStart,
        pickup_window_end: wednesdayTemplate.pickupWindowEnd,
        close_weekday: wednesdayTemplate.closeWeekday,
        close_time: wednesdayTemplate.closeTime,
        open_weekday: wednesdayTemplate.openWeekday,
        open_time: wednesdayTemplate.openTime,
        pickup_place: pickupPlace,
        pickup_address: address,
        payment_mode: wednesdayTemplate.paymentMode,
        tips_enabled: wednesdayTemplate.tipsEnabled,
      },
      { onConflict: "slug", ignoreDuplicates: !reset },
    )
    .select("id"),
  "template",
);
const templateId =
  (tpl as { id: string }[])[0]?.id ??
  (
    check(
      await sb.from("drop_templates").select("id").eq("slug", wednesdayTemplate.slug).single(),
      "read template",
    ) as {
      id: string;
    }
  ).id;
check(
  await sb.from("drop_template_items").upsert(
    wednesdayTemplate.items.map((slug, i) => ({ template_id: templateId, product_id: pid(slug), sort: i })),
    { onConflict: "template_id,product_id", ignoreDuplicates: !reset },
  ),
  "template items",
);

// ── drops ──
for (const d of shopDrops) {
  const row = {
    slug: d.slug,
    title: d.title,
    basket_label: d.basketLabel,
    kind: d.kind,
    template_id: d.kind === "weekly" ? templateId : null,
    status: d.status,
    opens_at: d.opensAt,
    closes_at: d.closesAt,
    pickup_date: d.pickupDate,
    pickup_window_start: d.pickupWindowStart,
    pickup_window_end: d.pickupWindowEnd,
    pickup_place: pickupPlace,
    pickup_address: address,
    payment_mode: d.paymentMode,
    tips_enabled: d.tipsEnabled,
    notes: d.notes ?? null,
  };
  check(
    await sb.from("drops").upsert(row, { onConflict: "slug", ignoreDuplicates: !reset }),
    `drop ${d.slug}`,
  );
  const drop = check(await sb.from("drops").select("id").eq("slug", d.slug).single(), "read drop") as {
    id: string;
  };
  check(
    await sb.from("drop_items").upsert(
      d.items.map((it, i) => ({
        drop_id: drop.id,
        product_id: pid(it.slug),
        max_qty: it.maxQty ?? null, // [CONFIRM: per-item quantity limits] none set until she says
        disabled_option_ids: (it.disabledOptions ?? []).map((k) => oid(it.slug, k)).filter(Boolean),
        sort: i,
      })),
      { onConflict: "drop_id,product_id", ignoreDuplicates: !reset },
    ),
    `drop items ${d.slug}`,
  );
}

const counts = await Promise.all(
  ["products", "product_options", "drops", "drop_items", "drop_templates"].map(async (t) => {
    const { count } = await sb.from(t).select("*", { count: "exact", head: true });
    return `${t}: ${count}`;
  }),
);
console.log(`Seeded her menu${reset ? " (reset)" : ""}. ${counts.join(", ")}`);
