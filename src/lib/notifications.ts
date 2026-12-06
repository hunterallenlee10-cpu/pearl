import "server-only";
import { db } from "./supabase/server";
import { getCheckout, type OrderView } from "./orders";
import { getSettings } from "./settings";
import { pickupIcs } from "./ics";
import { publicOrigin, sendEmail, sendSms } from "./messaging";
import {
  announcement,
  cancellation,
  cancellationAlert,
  newOrderAlert,
  orderConfirmation,
  pickupReminder,
  pickupReminderSms,
} from "./email/templates";
import { addDays, easternDate } from "./time";
import { business } from "@/content/business";

// What happens after an order changes. Every function is safe to call twice: the outbox
// remembers what already went out for each order.

const LIVE = ["paid", "pay_at_pickup"];

async function groupToken(groupId: string) {
  const { data } = await db().from("checkout_groups").select("token").eq("id", groupId).maybeSingle();
  return data?.token as string | undefined;
}

async function customerOfGroup(groupId: string) {
  const { data } = await db()
    .from("checkout_groups")
    .select("customer:customers (id, name, email, phone)")
    .eq("id", groupId)
    .single();
  return data?.customer as unknown as {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  };
}

const orderUrl = (token: string) => `${publicOrigin()}/pre-order/thanks?ref=${token}`;

export async function onOrdersPlaced(groupId: string): Promise<void> {
  try {
    const token = await groupToken(groupId);
    const view = token ? await getCheckout(token) : null;
    if (!view) return;
    const orders = view.orders.filter((o) => LIVE.includes(o.status));
    if (!orders.length) return;
    const customer = await customerOfGroup(groupId);
    const settings = await getSettings();
    const first = orders[0];
    const origin = publicOrigin();

    if (customer?.email)
      await sendEmail(
        customer.email,
        orderConfirmation({ name: customer.name, orders, orderUrl: orderUrl(token!) }),
        {
          kind: "order_confirmation",
          orderId: first.id,
          customerId: customer.id,
          dedupe: true,
          replyTo: business.email,
          attachments: orders.map((o) => ({
            filename: `pearl-bakery-${o.number.toLowerCase()}.ics`,
            content: pickupIcs(o, origin),
            contentType: "text/calendar",
          })),
        },
      );

    const { data: noteRow } = await db().from("orders").select("notes").eq("id", first.id).single();
    await sendEmail(
      settings.notifications.email,
      newOrderAlert({ customer, notes: noteRow?.notes ?? null, orders, adminUrl: `${origin}/admin/orders` }),
      { kind: "new_order_alert", orderId: first.id, dedupe: true, replyTo: customer?.email ?? undefined },
    );
  } catch (e) {
    console.error("order emails failed", (e as Error).message);
  }
}

export async function onOrderCancelled(orderId: string): Promise<void> {
  try {
    const { data: o } = await db()
      .from("orders")
      .select("checkout_group, refunded_cents")
      .eq("id", orderId)
      .single();
    if (!o) return;
    const token = await groupToken(o.checkout_group);
    const view = token ? await getCheckout(token) : null;
    const order = view?.orders.find((x) => x.id === orderId);
    if (!view || !order) return;
    const customer = await customerOfGroup(o.checkout_group);
    const settings = await getSettings();
    if (customer?.email)
      await sendEmail(
        customer.email,
        cancellation({ name: customer.name, order, refundedCents: o.refunded_cents }),
        {
          kind: "cancellation",
          orderId,
          customerId: customer.id,
          dedupe: true,
          replyTo: business.email,
        },
      );
    await sendEmail(
      settings.notifications.email,
      cancellationAlert({ customer: customer?.name ?? "A customer", order, refundedCents: o.refunded_cents }),
      { kind: "cancellation_alert", orderId, dedupe: true },
    );
  } catch (e) {
    console.error("cancellation emails failed", (e as Error).message);
  }
}

// ── Pickup reminders ──────────────────────────────────────────────────────────

/**
 * "evening": orders picked up tomorrow (sent around 6 PM Eastern the day before).
 * "morning": orders picked up today, only if she turned morning reminders on.
 */
export async function sendPickupReminders(which: "evening" | "morning", now = new Date()) {
  const settings = await getSettings();
  if (which === "evening" && !settings.reminders.eveningBefore) return { sent: 0, skipped: "off" };
  if (which === "morning" && !settings.reminders.morningOf) return { sent: 0, skipped: "off" };
  const today = easternDate(now);
  const pickupDate = which === "evening" ? addDays(today, 1) : today;
  const sentCol = which === "evening" ? "reminder_sent_at" : "morning_reminder_sent_at";

  const { data: rows, error } = await db()
    .from("orders")
    .select("id, checkout_group, sms_reminder, drop:drops!inner (pickup_date)")
    .in("status", LIVE)
    .is(sentCol, null)
    .eq("drop.pickup_date", pickupDate);
  if (error) throw error;

  let sent = 0;
  for (const r of rows ?? []) {
    const token = await groupToken(r.checkout_group);
    const view = token ? await getCheckout(token, now) : null;
    const order = view?.orders.find((x) => x.id === r.id);
    if (!view || !order) continue;
    const customer = await customerOfGroup(r.checkout_group);
    const when = which === "evening" ? "tomorrow" : "today";
    if (customer?.email)
      await sendEmail(
        customer.email,
        pickupReminder({ name: customer.name, order, when, orderUrl: orderUrl(token!) }),
        {
          kind: `pickup_reminder_${which}`,
          orderId: order.id,
          customerId: customer.id,
          dedupe: true,
          replyTo: business.email,
        },
      );
    if (r.sms_reminder && customer?.phone)
      await sendSms(customer.phone, pickupReminderSms(order, when), {
        kind: `pickup_reminder_${which}`,
        orderId: order.id,
        customerId: customer.id,
        dedupe: true,
      });
    await db()
      .from("orders")
      .update({ [sentCol]: new Date().toISOString() })
      .eq("id", order.id);
    sent++;
  }
  return { sent, pickupDate };
}

// ── Announcements to subscribers ("Orders are open", "Running late") ────────────

export type AnnouncementResult = { emails: number; texts: number; skipped: number };

export function unsubscribeUrl(prefsToken: string, channel: "email" | "sms" = "email") {
  return `${publicOrigin()}/api/unsubscribe?token=${prefsToken}&channel=${channel}`;
}
export function preferencesUrl(prefsToken: string) {
  return `${publicOrigin()}/preferences?token=${prefsToken}`;
}

export async function sendAnnouncement(id: string): Promise<AnnouncementResult> {
  const { data: a, error } = await db()
    .from("announcements")
    .select("id, kind, subject, body, channels, drop_id, sent_at")
    .eq("id", id)
    .single();
  if (error) throw error;
  const channels = (a.channels ?? ["email"]) as string[];
  const result: AnnouncementResult = { emails: 0, texts: 0, skipped: 0 };

  // "Running late" goes to the people picking up; everything else to subscribers.
  type Person = {
    id: string;
    email: string | null;
    phone: string | null;
    email_opt_in: boolean;
    sms_opt_in: boolean;
    prefs_token: string;
  };
  let people: Person[] = [];
  if (a.kind === "running_late" && a.drop_id) {
    const { data } = await db()
      .from("orders")
      .select("sms_reminder, customer:customers (id, email, phone, email_opt_in, sms_opt_in, prefs_token)")
      .eq("drop_id", a.drop_id)
      .in("status", LIVE);
    const seen = new Set<string>();
    for (const o of data ?? []) {
      const c = o.customer as unknown as Person;
      if (!c || seen.has(c.id)) continue;
      seen.add(c.id);
      // order updates go to every customer by email, and by text only with consent
      people.push({ ...c, email_opt_in: true, sms_opt_in: c.sms_opt_in || o.sms_reminder });
    }
  } else {
    const { data } = await db()
      .from("customers")
      .select("id, email, phone, email_opt_in, sms_opt_in, prefs_token")
      .or("email_opt_in.eq.true,sms_opt_in.eq.true");
    people = (data ?? []) as Person[];
  }

  const shopUrl = `${publicOrigin()}/order`;
  for (const c of people) {
    if (channels.includes("email") && c.email && c.email_opt_in) {
      const unsub = unsubscribeUrl(c.prefs_token);
      const email = announcement({
        subject: a.subject,
        body: a.body,
        ctaUrl: a.kind === "orders_open" ? shopUrl : undefined,
        ctaLabel: "Order now",
        unsubscribeUrl: unsub,
        preferencesUrl: preferencesUrl(c.prefs_token),
      });
      const s = await sendEmail(c.email, email, {
        kind: `announcement_${a.kind}`,
        announcementId: a.id,
        customerId: c.id,
        dedupe: true,
        replyTo: business.email,
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      if (s === "sent") result.emails++;
      else if (s === "skipped") result.skipped++;
    }
    if (channels.includes("sms") && c.phone && c.sms_opt_in) {
      const text = `Pearl Bakery: ${a.subject}${a.kind === "orders_open" ? ` ${shopUrl}` : ""} Reply STOP to stop.`;
      const s = await sendSms(c.phone, text.slice(0, 320), {
        kind: `announcement_${a.kind}`,
        announcementId: a.id,
        customerId: c.id,
        dedupe: true,
      });
      if (s === "sent") result.texts++;
      else if (s === "skipped") result.skipped++;
    }
  }
  await db()
    .from("announcements")
    .update({
      sent_at: new Date().toISOString(),
      recipients_count: result.emails + result.texts + result.skipped,
    })
    .eq("id", a.id);
  return result;
}

export type { OrderView };
