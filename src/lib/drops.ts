import "server-only";
import { unstable_cache } from "next/cache";
import { db, dbReady, photoUrl } from "@/lib/supabase/server";
import { stripeConfig } from "@/lib/config";
import { effectivePaymentMode, effectiveStatus, nextWeeklyPickup, weeklyDropTimes } from "@/lib/drop-logic";
import { pickupPlace, shopDrops, shopProducts, wednesdayTemplate } from "@/content/shop-menu";
import { business } from "@/content/business";
import { getSettings } from "@/lib/settings";
import data from "@/data/images.json";
import type { ShopData, ShopDrop, ShopItem, ShopOption, ShopPhoto } from "@/lib/shop-types";

// The shop's server-only data layer. Every admin change calls revalidateTag(SHOP_TAG) so the
// shop and the homepage pick it up; if the database can't be reached, the shop falls back to
// the menu in src/content/shop-menu.ts (read-only: orders become emailed requests).

export const SHOP_TAG = "shop";
const siteImages = data as unknown as Record<string, { alt: string }>;

type Row = Record<string, any>;

export const DROP_SELECT = `
  id, slug, title, basket_label, kind, status, opens_at, closes_at, cancel_until, pickup_date,
  pickup_window_start, pickup_window_end, pickup_place, pickup_address, payment_mode, tips_enabled, intro,
  drop_items ( product_id, price_override_cents, max_qty, disabled_option_ids, sort,
    products ( id, slug, name, description, base_price_cents, allergens, allergens_confirmed, photo_paths,
      photo_is_example, photo_caption, active, sort,
      product_options ( id, key, group_label, label, help_text, off_label, price_delta_cents, kind, sort ) ) )`;

export function toPhotos(paths: string[], name: string): ShopPhoto[] {
  const out: ShopPhoto[] = [];
  for (const p of paths ?? []) {
    if (p.startsWith("site:")) {
      const id = p.slice(5);
      if (siteImages[id]) out.push({ kind: "site", id });
    } else if (p) {
      out.push({ kind: "upload", url: photoUrl(p), width: 1200, height: 1500, alt: name });
    }
  }
  return out;
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export function rowToDrop(
  r: Row,
  stock: Map<string, number | null>,
  now: Date,
  stripeReady: boolean,
): ShopDrop {
  const items: ShopItem[] = (r.drop_items ?? [])
    .filter((di: Row) => di.products?.active)
    .sort((a: Row, b: Row) => a.sort - b.sort || a.products.sort - b.products.sort)
    .map((di: Row) => {
      const p = di.products;
      const disabled: string[] = di.disabled_option_ids ?? [];
      const options: ShopOption[] = (p.product_options ?? [])
        .filter((o: Row) => !disabled.includes(o.id))
        .sort((a: Row, b: Row) => a.sort - b.sort)
        .map((o: Row) => ({
          id: o.id,
          key: o.key,
          groupLabel: o.group_label,
          label: o.label,
          helpText: o.help_text,
          offLabel: o.off_label,
          priceDeltaCents: o.price_delta_cents,
          kind: o.kind,
        }));
      const remaining = di.max_qty == null ? null : (stock.get(`${r.id}:${p.id}`) ?? di.max_qty);
      return {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description ?? "",
        priceCents: di.price_override_cents ?? p.base_price_cents,
        allergens: p.allergens_confirmed ? (p.allergens ?? []) : null,
        photos: toPhotos(p.photo_paths, p.name),
        photoIsExample: !!p.photo_is_example,
        photoCaption: p.photo_caption,
        options,
        maxQty: di.max_qty,
        remaining,
        soldOut: remaining !== null && remaining <= 0,
      } satisfies ShopItem;
    });
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    basketLabel: r.basket_label,
    kind: r.kind,
    status: effectiveStatus({ status: r.status, opensAt: r.opens_at, closesAt: r.closes_at }, now),
    opensAt: new Date(r.opens_at).toISOString(),
    closesAt: new Date(r.closes_at).toISOString(),
    cancelUntil: new Date(r.cancel_until ?? r.closes_at).toISOString(),
    pickupDate: r.pickup_date,
    pickupWindowStart: hhmm(r.pickup_window_start),
    pickupWindowEnd: hhmm(r.pickup_window_end),
    pickupPlace: r.pickup_place,
    pickupAddress: r.pickup_address,
    paymentMode: r.payment_mode,
    effectivePaymentMode: effectivePaymentMode(r.payment_mode, stripeReady),
    tipsEnabled: r.tips_enabled,
    intro: r.intro,
    items,
  };
}

async function stockFor(dropIds: string[]): Promise<Map<string, number | null>> {
  const m = new Map<string, number | null>();
  if (!dropIds.length) return m;
  const { data, error } = await db()
    .from("drop_item_stock")
    .select("drop_id, product_id, remaining")
    .in("drop_id", dropIds);
  if (error) throw error;
  for (const s of data ?? []) m.set(`${s.drop_id}:${s.product_id}`, s.remaining);
  return m;
}

/** Drops by id or slug straight from the database (no cache): for checkout, previews and the dashboard. */
export async function loadDrops(
  filter: { ids?: string[]; slugs?: string[]; openAt?: Date },
  now = new Date(),
): Promise<ShopDrop[]> {
  let q = db().from("drops").select(DROP_SELECT);
  if (filter.ids) q = q.in("id", filter.ids);
  if (filter.slugs) q = q.in("slug", filter.slugs);
  if (filter.openAt) {
    const iso = filter.openAt.toISOString();
    q = q.in("status", ["open", "scheduled"]).lte("opens_at", iso).gt("closes_at", iso);
  }
  const { data, error } = await q.order("pickup_date").order("closes_at");
  if (error) throw error;
  const rows = data ?? [];
  const stock = await stockFor(rows.map((r) => r.id));
  const stripeReady = stripeConfig().ready;
  return rows.map((r) => rowToDrop(r, stock, now, stripeReady));
}

/** The weekly drop and menu from shop-menu.ts, for when the database isn't available. */
export function fallbackShop(now: Date): ShopData {
  const pickupDate = nextWeeklyPickup(wednesdayTemplate, now);
  const times = weeklyDropTimes(wednesdayTemplate, pickupDate);
  const seeded = shopDrops.find((d) => d.slug === `wednesday-${pickupDate}`);
  const items: ShopItem[] = wednesdayTemplate.items.map((slug) => {
    const p = shopProducts.find((x) => x.slug === slug)!;
    return {
      productId: `fallback-${p.slug}`,
      slug: p.slug,
      name: p.name,
      description: p.description,
      priceCents: p.basePriceCents,
      allergens: p.allergens,
      photos: p.photos.filter((id) => siteImages[id]).map((id) => ({ kind: "site" as const, id })),
      photoIsExample: !!p.photoIsExample,
      photoCaption: p.photoCaption ?? null,
      options: (p.options ?? []).map((o) => ({
        id: `fallback-${p.slug}-${o.key}`,
        key: o.key,
        groupLabel: o.groupLabel,
        label: o.label,
        helpText: o.helpText ?? null,
        offLabel: o.offLabel ?? null,
        priceDeltaCents: o.priceDeltaCents,
        kind: o.kind,
      })),
      maxQty: null,
      remaining: null,
      soldOut: false,
    };
  });
  const opensAt = seeded ? new Date(seeded.opensAt) : times.opensAt;
  const drop: ShopDrop = {
    id: `fallback-${wednesdayTemplate.slug}-${pickupDate}`,
    slug: `${wednesdayTemplate.slug}-${pickupDate}`,
    title: wednesdayTemplate.title,
    basketLabel: wednesdayTemplate.basketLabel,
    kind: "weekly",
    status: now >= opensAt ? "open" : "scheduled",
    opensAt: opensAt.toISOString(),
    closesAt: times.closesAt.toISOString(),
    cancelUntil: times.closesAt.toISOString(),
    pickupDate,
    pickupWindowStart: wednesdayTemplate.pickupWindowStart,
    pickupWindowEnd: wednesdayTemplate.pickupWindowEnd,
    pickupPlace,
    pickupAddress: business.address.oneLine,
    paymentMode: "at_pickup",
    effectivePaymentMode: "at_pickup",
    tipsEnabled: false,
    intro: null,
    items,
  };
  return { source: "fallback", drops: drop.status === "open" ? [drop] : [], at: now.toISOString() };
}

async function readShop(): Promise<ShopData> {
  const now = new Date();
  if (!dbReady()) return fallbackShop(now);
  try {
    const [drops, settings] = await Promise.all([
      loadDrops({ openAt: now }, now),
      getSettings().catch(() => null),
    ]);
    return {
      source: "database",
      drops: drops.filter((d) => d.status === "open"),
      at: now.toISOString(),
      tipPresetsCents: settings?.tips.presetsCents,
    };
  } catch (e) {
    console.error("shop: database unavailable, using the menu file", (e as Error).message);
    return fallbackShop(now);
  }
}

/** Open drops for the shop and homepage, cached for a minute and refreshed on every admin change. */
export const getShopData = unstable_cache(readShop, ["shop-data"], { tags: [SHOP_TAG], revalidate: 60 });
