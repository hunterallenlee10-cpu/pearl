"use server";
import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { dbReady, db } from "@/lib/supabase/server";
import { rateLimited } from "@/lib/rate-limit";
import { stripeConfig } from "@/lib/config";
import { SHOP_TAG } from "@/lib/drops";
import {
  CheckoutError,
  cancelOrder,
  getCheckout,
  placeOrders,
  priceBasket,
  releaseGroup,
} from "@/lib/orders";
import { createCheckoutSession } from "@/lib/stripe";
import { EMAIL_CONSENT_TEXT, SMS_REMINDER_CONSENT_TEXT, normalizeEmail, normalizePhone } from "@/lib/contact";
import { formatMoney, optionSummary } from "@/lib/pricing";
import { formatPickup } from "@/lib/time";
import { onOrdersPlaced } from "@/lib/notifications";
import { sendRequest } from "./send-request";

const lineSchema = z.object({
  dropId: z.string().min(1).max(100),
  productId: z.string().min(1).max(100),
  optionIds: z.array(z.string().max(100)).max(10),
  qty: z.number().int().min(1).max(24),
  // only used when the database is offline and the order goes out as an emailed request
  name: z.string().max(200).optional(),
  optionLabels: z.array(z.string().max(200)).max(10).optional(),
  unitCents: z.number().int().min(0).max(1_000_000).optional(),
  dropTitle: z.string().max(200).optional(),
  pickup: z.string().max(200).optional(),
});

const schema = z.object({
  lines: z.array(lineSchema).min(1, "Your basket is empty.").max(60),
  name: z.string().trim().min(1, "Please add your name").max(100),
  email: z.string().trim().email("That email doesn't look right").max(200),
  phone: z.string().trim().max(40).optional().default(""),
  smsReminder: z.boolean().default(false),
  emailOptIn: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional().default(""),
  paymentMethod: z.enum(["online", "at_pickup"]),
  tipCents: z.number().int().min(0).max(10_000).default(0),
  company: z.string().max(0).optional().default(""),
});

export type CheckoutInput = z.input<typeof schema>;

export type CheckoutResult =
  | { ok: true; redirect: string; external: boolean }
  | { ok: true; requestSent: true }
  | { ok: false; message: string; fieldErrors?: Record<string, string>; code?: string; mailto?: string };

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto =
    h.get("x-forwarded-proto") ||
    (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "http://localhost:3000";
}

/** Without the database, the basket goes to the baker as an emailed request (the old flow). */
async function sendAsRequest(d: z.infer<typeof schema>): Promise<CheckoutResult> {
  const items = d.lines
    .map((l) => {
      const opts = l.optionLabels?.length
        ? ` (${optionSummary(l.optionLabels.map((label) => ({ label })))})`
        : "";
      const price = l.unitCents != null ? ` · ${formatMoney(l.unitCents * l.qty)}` : "";
      return `${l.qty} × ${l.name ?? "item"}${opts}${price}${l.pickup ? ` · ${l.pickup}` : ""}`;
    })
    .join("\n");
  const form = new FormData();
  form.set("kind", "preorder");
  form.set("name", d.name);
  form.set("email", d.email);
  form.set("phone", d.phone);
  form.set("items", items);
  form.set("notes", d.notes);
  form.set("campaign", [...new Set(d.lines.map((l) => l.dropTitle).filter(Boolean))].join(", "));
  const r = await sendRequest(null, form);
  if (r.ok) return { ok: true, requestSent: true };
  if (r.via === "mailto") return { ok: false, message: r.message, mailto: r.mailto, code: "mailto" };
  return { ok: false, message: r.message, fieldErrors: r.fieldErrors };
}

export async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    if (fieldErrors.company) return { ok: true, requestSent: true }; // bot: pretend it worked
    return { ok: false, message: "A couple of things need fixing.", fieldErrors };
  }
  const d = parsed.data;
  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.phone && !phone)
    return {
      ok: false,
      message: "That mobile number doesn't look right.",
      fieldErrors: { phone: "Please enter a 10 digit US mobile number" },
    };
  if (d.smsReminder && !phone)
    return {
      ok: false,
      message: "Add your mobile number for the text reminder, or untick it.",
      fieldErrors: { phone: "Needed for the text reminder" },
    };
  if (await rateLimited("checkout", 8))
    return {
      ok: false,
      message: "That's a lot of tries in a row. Please wait a few minutes, or email me directly.",
    };

  if (!dbReady()) return sendAsRequest(d);

  try {
    const priced = await priceBasket(d.lines);
    if (!priced.choices.includes(d.paymentMethod))
      return {
        ok: false,
        code: "payment_mode",
        message: priced.choices.length
          ? "Please choose how you'd like to pay."
          : "These pickups take payment differently. Please check out one pickup at a time.",
      };
    const email = normalizeEmail(d.email);
    const tip = d.paymentMethod === "online" && priced.tipsAllowed ? d.tipCents : 0;
    const placed = await placeOrders({
      lines: priced.lines,
      customer: { name: d.name, email, phone },
      paymentMethod: d.paymentMethod,
      tipCents: tip,
      notes: d.notes,
      smsReminder: d.smsReminder,
    });

    // consent, with the exact wording they saw
    const now = new Date().toISOString();
    const events: {
      customer_id: string;
      channel: string;
      action: string;
      wording: string;
      source: string;
    }[] = [];
    if (d.smsReminder)
      events.push({
        customer_id: placed.customerId,
        channel: "sms",
        action: "opt_in",
        wording: SMS_REMINDER_CONSENT_TEXT,
        // consent for this order's reminder only, not for marketing texts
        source: "checkout_reminder",
      });
    if (d.emailOptIn) {
      events.push({
        customer_id: placed.customerId,
        channel: "email",
        action: "opt_in",
        wording: EMAIL_CONSENT_TEXT,
        source: "checkout",
      });
      await db()
        .from("customers")
        .update({ email_opt_in: true, email_consent_at: now })
        .eq("id", placed.customerId);
    }
    if (events.length) {
      const { error: ce } = await db().from("consent_events").insert(events);
      if (ce) console.error("consent not recorded", ce.message);
    }
    revalidateTag(SHOP_TAG, "max");

    if (d.paymentMethod === "at_pickup") {
      await onOrdersPlaced(placed.groupId);
      return { ok: true, redirect: `/pre-order/thanks?ref=${placed.token}`, external: false };
    }

    const byId = new Map(priced.drops.map((x) => [x.id, x]));
    const session = await createCheckoutSession({
      groupId: placed.groupId,
      token: placed.token,
      orderNumbers: placed.orders.map((o) => o.number),
      email,
      tipCents: tip,
      origin: await origin(),
      lines: priced.lines.map((l) => {
        const drop = byId.get(l.drop.id)!;
        return {
          name: l.options.length ? `${l.name} (${optionSummary(l.options)})` : l.name,
          description: `${drop.basketLabel} pickup: ${formatPickup(drop.pickupDate, drop.pickupWindowStart, drop.pickupWindowEnd, true)}`,
          unitCents: l.unitCents,
          qty: l.qty,
        };
      }),
    });
    await db().from("checkout_groups").update({ stripe_checkout_id: session.id }).eq("id", placed.groupId);
    await db().from("orders").update({ stripe_checkout_id: session.id }).eq("checkout_group", placed.groupId);
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return { ok: true, redirect: session.url, external: true };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, message: e.message, code: e.code };
    console.error("checkout failed", (e as Error).message);
    return {
      ok: false,
      message: stripeConfig().ready
        ? "Something went wrong on our side and you were not charged. Please try again in a minute."
        : "Something went wrong on our side. Please try again in a minute, or email me your order.",
    };
  }
}

/** They backed out of Stripe's page: give the stock back straight away instead of waiting 30 minutes. */
export async function releaseAbandoned(token: string): Promise<void> {
  if (!dbReady()) return;
  const view = await getCheckout(token);
  if (view && view.orders.some((o) => o.status === "pending_payment")) {
    await releaseGroup(view.groupId);
    revalidateTag(SHOP_TAG, "max");
  }
}

export type CancelState = { ok: boolean; message: string } | null;

export async function cancelMyOrder(_prev: CancelState, form: FormData): Promise<CancelState> {
  const token = String(form.get("ref") ?? "");
  const orderId = String(form.get("order") ?? "");
  if (await rateLimited("cancel", 10))
    return { ok: false, message: "Please wait a few minutes and try again." };
  try {
    const r = await cancelOrder(token, orderId);
    if (!r.ok) return { ok: false, message: r.message };
    revalidateTag(SHOP_TAG, "max");
    return {
      ok: true,
      message: r.refundedCents
        ? `Cancelled. Your refund of ${formatMoney(r.refundedCents)} is on its way back to your card (it usually shows within 5 to 10 days).`
        : "Cancelled. Thanks for letting me know.",
    };
  } catch (e) {
    console.error("cancel failed", (e as Error).message);
    return { ok: false, message: "Something went wrong. Please email me and I'll sort it out." };
  }
}
