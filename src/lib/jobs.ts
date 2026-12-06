import "server-only";
import { db } from "./supabase/server";
import { easternParts } from "./time";
import { nextWeeklyPickup, followingWeek, weeklyDropTimes, weeklySlug } from "./drop-logic";

// The scheduled jobs (see vercel.json). Each is safe to run as often as it likes.

/** Daily housekeeping: store the status drops already have by their times, give back stock from abandoned checkouts. */
export async function tick() {
  const [{ data: statuses, error: e1 }, { data: released, error: e2 }] = await Promise.all([
    db().rpc("advance_drop_statuses"),
    db().rpc("release_expired_reservations"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return { statuses, released };
}

/**
 * Make sure the next two Wednesday drops exist, created from the template as "scheduled" so she
 * can edit them before they open. Never touches a drop that already exists.
 */
export async function ensureWeeklyDrops(now = new Date()) {
  const { data: templates, error } = await db()
    .from("drop_templates")
    .select(TEMPLATE_SELECT)
    .eq("active", true);
  if (error) throw error;
  const created: string[] = [];
  for (const t of (templates ?? []) as TemplateRow[]) {
    const first = nextWeeklyPickup(templateTimes(t), now);
    for (const pickupDate of [first, followingWeek(first)]) {
      const made = await createDropFromTemplate(t, pickupDate, "scheduled");
      if (made.created) created.push(made.slug);
    }
  }
  return { created };
}

export const TEMPLATE_SELECT =
  "*, items:drop_template_items (product_id, price_override_cents, max_qty, disabled_option_ids, sort)";

export type TemplateRow = {
  id: string;
  slug: string;
  title: string;
  basket_label: string;
  pickup_weekday: number;
  close_weekday: number;
  close_time: string;
  open_weekday: number;
  open_time: string;
  pickup_window_start: string | null;
  pickup_window_end: string | null;
  pickup_place: string;
  pickup_address: string;
  payment_mode: string;
  tips_enabled: boolean;
  items: {
    product_id: string;
    price_override_cents: number | null;
    max_qty: number | null;
    disabled_option_ids: string[];
    sort: number;
  }[];
};

export const templateTimes = (t: TemplateRow) => ({
  pickupWeekday: t.pickup_weekday,
  closeWeekday: t.close_weekday,
  closeTime: t.close_time,
  openWeekday: t.open_weekday,
  openTime: t.open_time,
});

/** One drop for one pickup date from a template, with its items. Never duplicates a slug. */
export async function createDropFromTemplate(
  t: TemplateRow,
  pickupDate: string,
  status: "scheduled" | "draft",
): Promise<{ id: string | null; slug: string; created: boolean }> {
  const slug = weeklySlug(t.slug, pickupDate);
  const { data: existing } = await db().from("drops").select("id").eq("slug", slug).maybeSingle();
  if (existing) return { id: existing.id, slug, created: false };
  const times = weeklyDropTimes(templateTimes(t), pickupDate);
  const { data: drop, error: e } = await db()
    .from("drops")
    .insert({
      slug,
      title: t.title,
      basket_label: t.basket_label,
      kind: "weekly",
      template_id: t.id,
      opens_at: times.opensAt.toISOString(),
      closes_at: times.closesAt.toISOString(),
      cancel_until: times.closesAt.toISOString(),
      pickup_date: pickupDate,
      pickup_window_start: t.pickup_window_start,
      pickup_window_end: t.pickup_window_end,
      pickup_place: t.pickup_place,
      pickup_address: t.pickup_address,
      payment_mode: t.payment_mode,
      tips_enabled: t.tips_enabled,
      status,
    })
    .select("id")
    .single();
  if (e) {
    if (e.code === "23505") return { id: null, slug, created: false }; // created by a parallel run
    throw e;
  }
  if (t.items?.length) {
    const { error: e3 } = await db()
      .from("drop_items")
      .insert(t.items.map((i) => ({ ...i, drop_id: drop.id })));
    if (e3) throw e3;
  }
  return { id: drop.id, slug, created: true };
}

/** Vercel runs cron in UTC, so reminder jobs are scheduled at both offsets and act only at the right Eastern hour. */
export function isEasternHour(hour: number, now = new Date()) {
  return easternParts(now).hour === hour;
}
