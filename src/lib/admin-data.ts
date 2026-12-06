import "server-only";
import { db } from "./supabase/server";
import { addDays, easternDate } from "./time";
import { effectiveStatus } from "./drop-logic";
import { LIVE_STATUSES } from "./admin-labels";
import type { DropStatus } from "./shop-types";

// Reads for the dashboard. Every caller has already passed requireAdmin().

type Row = Record<string, any>;

export type AdminOrder = {
  id: string;
  number: string;
  status: string;
  paymentMethod: "online" | "at_pickup";
  subtotalCents: number;
  tipCents: number;
  totalCents: number;
  refundedCents: number;
  paidAt: string | null;
  pickedUpAt: string | null;
  cancelledAt: string | null;
  cancelledReason: string | null;
  createdAt: string;
  notes: string | null;
  smsReminder: boolean;
  customer: { id: string; name: string; email: string | null; phone: string | null };
  drop: {
    id: string;
    title: string;
    basketLabel: string;
    pickupDate: string;
    pickupWindowStart: string | null;
    pickupWindowEnd: string | null;
  };
  items: { name: string; options: string[]; unitCents: number; qty: number }[];
};

const ORDER_SELECT = `id, number, status, payment_method, subtotal_cents, tip_cents, total_cents, refunded_cents,
  paid_at, picked_up_at, cancelled_at, cancelled_reason, created_at, notes, sms_reminder,
  customer:customers (id, name, email, phone),
  drop:drops!inner (id, title, basket_label, pickup_date, pickup_window_start, pickup_window_end),
  items:order_items (name_snapshot, options_snapshot, unit_price_cents, qty)`;

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

function toOrder(r: Row): AdminOrder {
  return {
    id: r.id,
    number: r.number,
    status: r.status,
    paymentMethod: r.payment_method,
    subtotalCents: r.subtotal_cents,
    tipCents: r.tip_cents,
    totalCents: r.total_cents,
    refundedCents: r.refunded_cents,
    paidAt: r.paid_at,
    pickedUpAt: r.picked_up_at,
    cancelledAt: r.cancelled_at,
    cancelledReason: r.cancelled_reason,
    createdAt: r.created_at,
    notes: r.notes,
    smsReminder: r.sms_reminder,
    customer: r.customer ?? { id: "", name: "", email: null, phone: null },
    drop: {
      id: r.drop.id,
      title: r.drop.title,
      basketLabel: r.drop.basket_label,
      pickupDate: r.drop.pickup_date,
      pickupWindowStart: hhmm(r.drop.pickup_window_start),
      pickupWindowEnd: hhmm(r.drop.pickup_window_end),
    },
    items: (r.items ?? []).map((i: Row) => ({
      name: i.name_snapshot,
      options: (i.options_snapshot ?? []).map((o: Row) => o.label),
      unitCents: i.unit_price_cents,
      qty: i.qty,
    })),
  };
}

export type OrderFilter = {
  dropId?: string;
  pickupDate?: string;
  /** "active" (default), "cancelled", "waiting" or "all" */
  show?: string;
  q?: string;
  customerId?: string;
  limit?: number;
};

export async function listOrders(f: OrderFilter = {}): Promise<AdminOrder[]> {
  let q = db().from("orders").select(ORDER_SELECT);
  if (f.dropId) q = q.eq("drop_id", f.dropId);
  if (f.pickupDate) q = q.eq("drop.pickup_date", f.pickupDate);
  if (f.customerId) q = q.eq("customer_id", f.customerId);
  const show = f.show ?? "active";
  if (show === "active") q = q.in("status", [...LIVE_STATUSES]);
  else if (show === "cancelled")
    q = q.in("status", ["cancelled", "refunded"]).neq("cancelled_reason", "payment_expired");
  else if (show === "waiting") q = q.eq("status", "pending_payment");
  else if (show !== "all") q = q.eq("status", show);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(f.limit ?? 500);
  if (error) throw error;
  let orders = (data ?? []).map(toOrder);
  const term = f.q?.trim().toLowerCase();
  if (term)
    orders = orders.filter((o) =>
      [o.number, o.customer.name, o.customer.email ?? "", o.customer.phone ?? ""].some((v) =>
        v.toLowerCase().includes(term),
      ),
    );
  return orders;
}

export async function getOrder(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data, error } = await db().from("orders").select(ORDER_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: messages } = await db()
    .from("messages")
    .select("id, channel, kind, to_address, status, error, created_at")
    .eq("order_id", id)
    .order("created_at");
  return { order: toOrder(data), messages: messages ?? [] };
}

// ── Drops ──────────────────────────────────────────────────────────────────

export type AdminDrop = {
  id: string;
  slug: string;
  title: string;
  basketLabel: string;
  kind: "weekly" | "one_off";
  status: DropStatus;
  storedStatus: DropStatus;
  opensAt: string;
  closesAt: string;
  cancelUntil: string | null;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  pickupPlace: string;
  pickupAddress: string;
  paymentMode: "online" | "at_pickup" | "both";
  tipsEnabled: boolean;
  intro: string | null;
  notes: string | null;
  announcedAt: string | null;
  orderCount: number;
  itemCount: number;
};

function toDrop(r: Row, now: Date): AdminDrop {
  const live = (r.orders ?? []).filter((o: Row) => (LIVE_STATUSES as readonly string[]).includes(o.status));
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    basketLabel: r.basket_label,
    kind: r.kind,
    status: effectiveStatus({ status: r.status, opensAt: r.opens_at, closesAt: r.closes_at }, now),
    storedStatus: r.status,
    opensAt: r.opens_at,
    closesAt: r.closes_at,
    cancelUntil: r.cancel_until,
    pickupDate: r.pickup_date,
    pickupWindowStart: hhmm(r.pickup_window_start),
    pickupWindowEnd: hhmm(r.pickup_window_end),
    pickupPlace: r.pickup_place,
    pickupAddress: r.pickup_address,
    paymentMode: r.payment_mode,
    tipsEnabled: r.tips_enabled,
    intro: r.intro,
    notes: r.notes,
    announcedAt: r.announced_at,
    orderCount: live.length,
    itemCount: (r.drop_items ?? []).length,
  };
}

const DROP_LIST_SELECT = `*, orders (status), drop_items (product_id)`;

export async function listDrops(opts: { archived?: boolean } = {}, now = new Date()): Promise<AdminDrop[]> {
  let q = db().from("drops").select(DROP_LIST_SELECT);
  q = opts.archived ? q.eq("status", "archived") : q.neq("status", "archived");
  const { data, error } = await q.order("pickup_date", { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []).map((r) => toDrop(r, now));
}

export async function getDrop(id: string, now = new Date()) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data, error } = await db()
    .from("drops")
    .select(`*, orders (status), drop_items (product_id, price_override_cents, max_qty, sort)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [{ data: stock }, { data: sent }] = await Promise.all([
    db().from("drop_item_stock").select("product_id, held_qty, remaining").eq("drop_id", id),
    db()
      .from("announcements")
      .select("kind, subject, channels, sent_at, recipients_count")
      .eq("drop_id", id)
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false }),
  ]);
  return {
    announcements: (sent ?? []) as {
      kind: string;
      subject: string;
      channels: string[];
      sent_at: string;
      recipients_count: number;
    }[],
    drop: toDrop(data, now),
    items: (data.drop_items ?? []) as {
      product_id: string;
      price_override_cents: number | null;
      max_qty: number | null;
      sort: number;
    }[],
    stock: new Map<string, { held: number; remaining: number | null }>(
      (stock ?? []).map((s) => [s.product_id, { held: s.held_qty, remaining: s.remaining }]),
    ),
  };
}

export async function listTemplates() {
  const { data, error } = await db()
    .from("drop_templates")
    .select("id, slug, title, pickup_weekday, active")
    .order("title");
  if (error) throw error;
  return data ?? [];
}

/** The pickup the dashboard's Today tab is about: today's if there is one, else the next one. */
export async function nextPickupDate(now = new Date()): Promise<string | null> {
  const today = easternDate(now);
  const { data, error } = await db()
    .from("drops")
    .select("pickup_date")
    .gte("pickup_date", today)
    .in("status", ["scheduled", "open", "closed"])
    .order("pickup_date")
    .limit(1);
  if (error) throw error;
  return data?.[0]?.pickup_date ?? null;
}

export async function dropsOnDate(date: string, now = new Date()) {
  const { data, error } = await db()
    .from("drops")
    .select(DROP_LIST_SELECT)
    .eq("pickup_date", date)
    .neq("status", "archived")
    .order("title");
  if (error) throw error;
  return (data ?? []).map((r) => toDrop(r, now));
}

/** Pickup dates that have orders, newest first, for the bake list picker. */
export async function pickupDates(now = new Date()): Promise<string[]> {
  const from = addDays(easternDate(now), -60);
  const { data, error } = await db()
    .from("drops")
    .select("pickup_date")
    .gte("pickup_date", from)
    .neq("status", "archived")
    .order("pickup_date", { ascending: false });
  if (error) throw error;
  return [...new Set((data ?? []).map((d) => d.pickup_date as string))];
}

// ── Menu ───────────────────────────────────────────────────────────────────

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  basePriceCents: number;
  allergens: string[];
  allergensConfirmed: boolean;
  photoPaths: string[];
  photoIsExample: boolean;
  photoCaption: string | null;
  needsReview: boolean;
  reviewNote: string | null;
  active: boolean;
  sort: number;
  options: {
    id: string;
    key: string;
    groupLabel: string;
    label: string;
    helpText: string | null;
    offLabel: string | null;
    priceDeltaCents: number;
    kind: "checkbox" | "radio";
    sort: number;
  }[];
};

const PRODUCT_SELECT = `*, product_options (*)`;

function toProduct(r: Row): AdminProduct {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    basePriceCents: r.base_price_cents,
    allergens: r.allergens ?? [],
    allergensConfirmed: r.allergens_confirmed,
    photoPaths: r.photo_paths ?? [],
    photoIsExample: r.photo_is_example,
    photoCaption: r.photo_caption,
    needsReview: r.needs_review,
    reviewNote: r.review_note,
    active: r.active,
    sort: r.sort,
    options: (r.product_options ?? [])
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
        sort: o.sort,
      })),
  };
}

export async function listProducts(): Promise<AdminProduct[]> {
  const { data, error } = await db().from("products").select(PRODUCT_SELECT).order("sort").order("name");
  if (error) throw error;
  return (data ?? []).map(toProduct);
}

export async function getProduct(id: string): Promise<AdminProduct | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data, error } = await db().from("products").select(PRODUCT_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toProduct(data) : null;
}

// ── People ─────────────────────────────────────────────────────────────────

export type AdminCustomer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  emailOptIn: boolean;
  smsOptIn: boolean;
  smsConsentText: string | null;
  smsConsentAt: string | null;
  emailConsentAt: string | null;
  source: string;
  notes: string | null;
  createdAt: string;
  orderCount: number;
};

function toCustomer(r: Row): AdminCustomer {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    emailOptIn: r.email_opt_in,
    smsOptIn: r.sms_opt_in,
    smsConsentText: r.sms_consent_text,
    smsConsentAt: r.sms_consent_at,
    emailConsentAt: r.email_consent_at,
    source: r.source,
    notes: r.notes,
    createdAt: r.created_at,
    orderCount: (r.orders ?? []).filter((o: Row) => (LIVE_STATUSES as readonly string[]).includes(o.status))
      .length,
  };
}

export async function listCustomers(f: { q?: string; show?: string } = {}): Promise<AdminCustomer[]> {
  let q = db().from("customers").select("*, orders (status)");
  if (f.show === "email") q = q.eq("email_opt_in", true);
  else if (f.show === "sms") q = q.eq("sms_opt_in", true);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(5000);
  if (error) throw error;
  let people = (data ?? []).map(toCustomer);
  if (f.show === "customers") people = people.filter((p) => p.orderCount > 0);
  const term = f.q?.trim().toLowerCase();
  if (term)
    people = people.filter((p) =>
      [p.name, p.email ?? "", p.phone ?? ""].some((v) => v.toLowerCase().includes(term)),
    );
  return people;
}

export async function getCustomer(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data, error } = await db()
    .from("customers")
    .select("*, orders (status)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [{ data: consent }, orders] = await Promise.all([
    db()
      .from("consent_events")
      .select("channel, action, wording, source, created_at")
      .eq("customer_id", id)
      .order("created_at", { ascending: false }),
    listOrders({ customerId: id, show: "all", limit: 200 }),
  ]);
  return { customer: toCustomer(data), consent: consent ?? [], orders };
}

export async function subscriberCounts() {
  const [email, sms] = await Promise.all([
    db().from("customers").select("id", { count: "exact", head: true }).eq("email_opt_in", true),
    db().from("customers").select("id", { count: "exact", head: true }).eq("sms_opt_in", true),
  ]);
  const { count: either } = await db()
    .from("customers")
    .select("id", { count: "exact", head: true })
    .or("email_opt_in.eq.true,sms_opt_in.eq.true");
  return { email: email.count ?? 0, sms: sms.count ?? 0, total: either ?? 0 };
}

// ── Quotes ─────────────────────────────────────────────────────────────────

export async function listQuotes(show = "open") {
  let q = db()
    .from("quote_requests")
    .select(
      "id, kind, name, email, phone, details, notes, status, quoted_cents, deposit_cents, stripe_payment_link, reply_message, replied_at, created_at",
    );
  if (show === "open") q = q.in("status", ["new", "quoted", "deposit_paid"]);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(300);
  if (error) throw error;
  return data ?? [];
}

export async function countNewQuotes() {
  const { count } = await db()
    .from("quote_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");
  return count ?? 0;
}
