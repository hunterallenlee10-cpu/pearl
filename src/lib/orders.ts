import "server-only";
import { db } from "./supabase/server";
import { loadDrops } from "./drops";
import { stripeConfig } from "./config";
import { PricingError, clampQty, clampTip, resolveOptions } from "./pricing";
import { canSelfCancel, checkoutPaymentChoices, isOrderable } from "./drop-logic";
import { refundPayment, stripe } from "./stripe";
import { onOrderCancelled, onOrdersPlaced } from "./notifications";
import type { ShopDrop } from "./shop-types";

// Everything that turns a basket into orders. Prices always come from the database, never from
// the browser: the basket only says which item, which options and how many.

export type BasketInputLine = { dropId: string; productId: string; optionIds: string[]; qty: number };

export type PricedLine = {
  drop: ShopDrop;
  productId: string;
  name: string;
  options: { id: string; label: string; priceDeltaCents: number }[];
  unitCents: number;
  qty: number;
};

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly code: string = "checkout",
  ) {
    super(message);
  }
}

export async function priceBasket(lines: BasketInputLine[], now = new Date()) {
  const merged = new Map<string, BasketInputLine>();
  for (const l of lines) {
    const qty = clampQty(l.qty);
    if (qty <= 0) continue;
    const key = `${l.dropId}|${l.productId}|${[...new Set(l.optionIds)].sort().join(",")}`;
    const prev = merged.get(key);
    merged.set(key, {
      ...l,
      optionIds: [...new Set(l.optionIds)].sort(),
      qty: clampQty((prev?.qty ?? 0) + qty),
    });
  }
  if (!merged.size) throw new CheckoutError("Your basket is empty.", "empty_basket");
  const dropIds = [...new Set([...merged.values()].map((l) => l.dropId))];
  const drops = await loadDrops({ ids: dropIds }, now);
  const priced: PricedLine[] = [];
  for (const l of merged.values()) {
    const drop = drops.find((d) => d.id === l.dropId);
    if (!drop || !isOrderable(drop, now))
      throw new CheckoutError(
        drop ? `Ordering for ${drop.title} has closed.` : "Part of your basket is no longer available.",
        "drop_closed",
      );
    const item = drop.items.find((i) => i.productId === l.productId);
    if (!item) throw new CheckoutError("Something in your basket is no longer on the menu.", "not_on_menu");
    if (item.soldOut) throw new CheckoutError(`${item.name} just sold out.`, "sold_out");
    let opts;
    try {
      opts = resolveOptions(item, l.optionIds);
    } catch (e) {
      if (e instanceof PricingError) throw new CheckoutError(e.message, "bad_option");
      throw e;
    }
    priced.push({
      drop,
      productId: item.productId,
      name: item.name,
      options: opts.map((o) => ({ id: o.id, label: o.label, priceDeltaCents: o.priceDeltaCents })),
      unitCents: Math.max(0, item.priceCents + opts.reduce((s, o) => s + o.priceDeltaCents, 0)),
      qty: l.qty,
    });
  }
  const used = drops.filter((d) => priced.some((p) => p.drop.id === d.id));
  const choices = checkoutPaymentChoices(used.map((d) => d.effectivePaymentMode));
  const tipsAllowed = choices.includes("online") && used.some((d) => d.tipsEnabled);
  return { lines: priced, drops: used, choices, tipsAllowed };
}

const friendly = (msg: string, lines: PricedLine[]) => {
  const [code, slug, productId] = msg.split(":");
  const drop = lines.find((l) => l.drop.slug === slug)?.drop;
  switch (code) {
    case "sold_out": {
      const name = lines.find((l) => l.productId === productId)?.name ?? "One of your items";
      return new CheckoutError(`${name} just sold out. Please lower the quantity or remove it.`, "sold_out");
    }
    case "drop_closed":
      return new CheckoutError(`Ordering for ${drop?.title ?? "that pickup"} has closed.`, "drop_closed");
    case "payment_mode":
      return new CheckoutError(
        "Those pickups take payment differently. Please check out one at a time.",
        "payment_mode",
      );
    case "not_on_menu":
      return new CheckoutError("Something in your basket is no longer on the menu.", "not_on_menu");
    case "empty_basket":
      return new CheckoutError("Your basket is empty.", "empty_basket");
    default:
      return null;
  }
};

export type PlacedCheckout = {
  groupId: string;
  token: string;
  customerId: string;
  totalCents: number;
  orders: { id: string; number: string; drop_id: string; subtotal_cents: number }[];
};

export async function placeOrders(args: {
  lines: PricedLine[];
  customer: { name: string; email: string; phone: string | null };
  paymentMethod: "online" | "at_pickup";
  tipCents: number;
  notes: string;
  smsReminder: boolean;
}): Promise<PlacedCheckout> {
  const { data, error } = await db().rpc("place_order", {
    p_customer: args.customer,
    p_lines: args.lines.map((l) => ({
      drop_id: l.drop.id,
      product_id: l.productId,
      qty: l.qty,
      unit_price_cents: l.unitCents,
      name_snapshot: l.name,
      options_snapshot: l.options.map((o) => ({
        id: o.id,
        label: o.label,
        price_delta_cents: o.priceDeltaCents,
      })),
    })),
    p_payment_method: args.paymentMethod,
    p_tip_cents: clampTip(args.tipCents),
    p_notes: args.notes || null,
    p_sms_reminder: args.smsReminder,
    p_hold_minutes: 35,
    p_card_available: stripeConfig().ready,
  });
  if (error) {
    const f = friendly(error.message, args.lines);
    if (f) throw f;
    throw error;
  }
  const r = data as {
    group_id: string;
    token: string;
    customer_id: string;
    total_cents: number;
    orders: PlacedCheckout["orders"];
  };
  return {
    groupId: r.group_id,
    token: r.token,
    customerId: r.customer_id,
    totalCents: r.total_cents,
    orders: r.orders,
  };
}

// ── Reading a checkout back (confirmation page, calendar file, cancel) ─────────────

export type OrderView = {
  id: string;
  number: string;
  status: "pending_payment" | "paid" | "pay_at_pickup" | "picked_up" | "cancelled" | "refunded";
  paymentMethod: "online" | "at_pickup";
  subtotalCents: number;
  tipCents: number;
  totalCents: number;
  refundedCents: number;
  cancelledReason: string | null;
  canCancel: boolean;
  drop: {
    id: string;
    slug: string;
    title: string;
    basketLabel: string;
    kind: "weekly" | "one_off";
    closesAt: string;
    cancelUntil: string;
    pickupDate: string;
    pickupWindowStart: string | null;
    pickupWindowEnd: string | null;
    pickupPlace: string;
    pickupAddress: string;
  };
  items: { name: string; options: string[]; unitCents: number; qty: number }[];
};

export type CheckoutView = {
  groupId: string;
  token: string;
  paymentMethod: "online" | "at_pickup";
  stripeCheckoutId: string | null;
  customer: { name: string; email: string | null };
  orders: OrderView[];
};

const ORDER_SELECT = `id, number, status, payment_method, subtotal_cents, tip_cents, total_cents, refunded_cents,
  cancelled_reason,
  drop:drops (id, slug, title, basket_label, kind, closes_at, cancel_until, pickup_date, pickup_window_start,
    pickup_window_end, pickup_place, pickup_address),
  items:order_items (name_snapshot, options_snapshot, unit_price_cents, qty)`;

type OrderRow = {
  id: string;
  number: string;
  status: OrderView["status"];
  payment_method: "online" | "at_pickup";
  subtotal_cents: number;
  tip_cents: number;
  total_cents: number;
  refunded_cents: number;
  cancelled_reason: string | null;
  drop: {
    id: string;
    slug: string;
    title: string;
    basket_label: string;
    kind: "weekly" | "one_off";
    closes_at: string;
    cancel_until: string | null;
    pickup_date: string;
    pickup_window_start: string | null;
    pickup_window_end: string | null;
    pickup_place: string;
    pickup_address: string;
  };
  items: {
    name_snapshot: string;
    options_snapshot: { label: string }[];
    unit_price_cents: number;
    qty: number;
  }[];
};

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export function toOrderView(r: OrderRow, now = new Date()): OrderView {
  const drop = {
    id: r.drop.id,
    slug: r.drop.slug,
    title: r.drop.title,
    basketLabel: r.drop.basket_label,
    kind: r.drop.kind,
    closesAt: r.drop.closes_at,
    cancelUntil: r.drop.cancel_until ?? r.drop.closes_at,
    pickupDate: r.drop.pickup_date,
    pickupWindowStart: hhmm(r.drop.pickup_window_start),
    pickupWindowEnd: hhmm(r.drop.pickup_window_end),
    pickupPlace: r.drop.pickup_place,
    pickupAddress: r.drop.pickup_address,
  };
  return {
    id: r.id,
    number: r.number,
    status: r.status,
    paymentMethod: r.payment_method,
    subtotalCents: r.subtotal_cents,
    tipCents: r.tip_cents,
    totalCents: r.total_cents,
    refundedCents: r.refunded_cents,
    cancelledReason: r.cancelled_reason,
    canCancel: canSelfCancel(r, drop, now),
    drop,
    items: r.items.map((i) => ({
      name: i.name_snapshot,
      options: (i.options_snapshot ?? []).map((o) => o.label),
      unitCents: i.unit_price_cents,
      qty: i.qty,
    })),
  };
}

const TOKEN_RE = /^[a-f0-9]{64}$/;

export async function getCheckout(
  token: string | null | undefined,
  now = new Date(),
): Promise<CheckoutView | null> {
  if (!token || !TOKEN_RE.test(token)) return null;
  const { data: g, error } = await db()
    .from("checkout_groups")
    .select("id, token, payment_method, stripe_checkout_id, customer:customers (name, email)")
    .eq("token", token)
    .maybeSingle();
  if (error) throw error;
  if (!g) return null;
  const { data: orders, error: e2 } = await db()
    .from("orders")
    .select(ORDER_SELECT)
    .eq("checkout_group", g.id)
    .order("created_at");
  if (e2) throw e2;
  const customer = g.customer as unknown as { name: string; email: string | null } | null;
  return {
    groupId: g.id,
    token: g.token,
    paymentMethod: g.payment_method,
    stripeCheckoutId: g.stripe_checkout_id,
    customer: { name: customer?.name ?? "", email: customer?.email ?? null },
    orders: ((orders ?? []) as unknown as OrderRow[])
      .map((o) => toOrderView(o, now))
      .sort((a, b) => a.drop.pickupDate.localeCompare(b.drop.pickupDate)),
  };
}

// ── Payment results ─────────────────────────────────────────────────────────────

/** Payment came through. Safe to call more than once (webhook and the thanks page may both try). */
export async function confirmGroup(groupId: string, paymentIntent: string | null) {
  const { data, error } = await db().rpc("confirm_checkout", {
    p_group: groupId,
    p_payment_intent: paymentIntent,
  });
  if (error) throw error;
  if ((data as number) > 0) await onOrdersPlaced(groupId);
  return data as number;
}

/** Checkout abandoned or expired: give the stock back. */
export async function releaseGroup(groupId: string) {
  const { data, error } = await db().rpc("release_checkout", { p_group: groupId });
  if (error) throw error;
  return data as number;
}

/** The thanks page double-checks with Stripe in case the webhook hasn't arrived yet. */
export async function reconcileWithStripe(view: CheckoutView, sessionId: string | null): Promise<boolean> {
  if (!stripeConfig().ready || !view.orders.some((o) => o.status === "pending_payment")) return false;
  const id = view.stripeCheckoutId;
  if (!id || (sessionId && sessionId !== id)) return false;
  const s = await stripe().checkout.sessions.retrieve(id);
  if (s.payment_status === "paid" && s.metadata?.checkout_group === view.groupId) {
    const pi = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);
    await confirmGroup(view.groupId, pi);
    return true;
  }
  return false;
}

// ── Cancelling ──────────────────────────────────────────────────────────────────

export type CancelResult = { ok: true; refundedCents: number } | { ok: false; message: string };

/**
 * A customer cancels one order from their confirmation page. Before the cut-off, card payments are
 * refunded in full through Stripe; pay-at-pickup orders are simply released.
 */
export async function cancelOrder(token: string, orderId: string, now = new Date()): Promise<CancelResult> {
  const view = await getCheckout(token, now);
  const order = view?.orders.find((o) => o.id === orderId);
  if (!view || !order) return { ok: false, message: "We couldn't find that order." };
  if (!order.canCancel)
    return {
      ok: false,
      message: "The free cancellation window has passed. Please email me and I'll see what I can do.",
    };

  return cancelOrderById(orderId, "customer", now);
}

/**
 * Cancels one order: card payments are refunded in full through Stripe, pay-at-pickup and unpaid
 * orders are released. Used by the customer's cancel link and by the dashboard (no cut-off there).
 */
export async function cancelOrderById(
  orderId: string,
  reason: "customer" | "baker",
  now = new Date(),
): Promise<CancelResult> {
  // Look the order up again with its payment details (never sent to the browser).
  const { data: row, error } = await db()
    .from("orders")
    .select("status, payment_method, total_cents, refunded_cents, stripe_payment_intent")
    .eq("id", orderId)
    .single();
  if (error) throw error;

  if (row.status === "paid" && row.payment_method === "online") {
    if (!row.stripe_payment_intent)
      return {
        ok: false,
        message:
          reason === "customer"
            ? "Please email me to cancel this one."
            : "This card payment has no Stripe record to refund. Refund it from Stripe directly.",
      };
    const amount = row.total_cents - row.refunded_cents;
    const refund = amount > 0 ? await refundPayment(row.stripe_payment_intent, amount, orderId) : null;
    const { error: e2 } = await db()
      .from("orders")
      .update({
        status: "refunded",
        refunded_cents: row.total_cents,
        stripe_refund_id: refund?.id ?? null,
        cancelled_at: now.toISOString(),
        cancelled_reason: reason,
      })
      .eq("id", orderId)
      .eq("status", "paid");
    if (e2) throw e2;
    await onOrderCancelled(orderId);
    return { ok: true, refundedCents: amount };
  }

  const { data: updated, error: e3 } = await db()
    .from("orders")
    .update({
      status: "cancelled",
      cancelled_at: now.toISOString(),
      cancelled_reason: reason,
      reservation_expires_at: null,
    })
    .eq("id", orderId)
    // an at-pickup order she already marked paid can be cancelled too; she refunds that cash herself
    .in(
      "status",
      row.payment_method === "at_pickup"
        ? ["pay_at_pickup", "pending_payment", "paid"]
        : ["pay_at_pickup", "pending_payment"],
    )
    .select("id");
  if (e3) throw e3;
  if (updated?.length) await onOrderCancelled(orderId);
  return { ok: true, refundedCents: 0 };
}
