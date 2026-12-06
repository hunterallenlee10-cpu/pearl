"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/supabase/server";
import { adminAction, refreshEverything } from "@/lib/admin-action";
import { assertAdmin } from "@/lib/admin";
import {
  bool,
  dollarsToCents,
  done,
  fail,
  fromEasternInput,
  slugify,
  str,
  type ActionState,
} from "@/lib/admin-form";
import { addDays } from "@/lib/time";
import { createDropFromTemplate, TEMPLATE_SELECT, type TemplateRow } from "@/lib/jobs";
import { sendAnnouncement } from "@/lib/notifications";
import { twilioConfig } from "@/lib/config";

const UUID = /^[0-9a-f-]{36}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const MODES = ["online", "at_pickup", "both"];

async function uniqueSlug(base: string) {
  const root = base || "drop";
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    const { data } = await db().from("drops").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${root}-${Date.now()}`;
}

/** Create or edit a drop, with its items. */
export async function saveDrop(_prev: ActionState, form: FormData): Promise<ActionState> {
  let createdId: string | null = null;
  const result = await adminAction(async () => {
    const id = str(form.get("id"));
    const title = str(form.get("title"), 120);
    const basketLabel = str(form.get("basket_label"), 40) || title;
    const pickupDate = str(form.get("pickup_date"));
    const winStart = str(form.get("pickup_window_start"));
    const winEnd = str(form.get("pickup_window_end"));
    const opensAt = fromEasternInput(form.get("opens_at"));
    const closesAt = fromEasternInput(form.get("closes_at"));
    const cancelUntil = fromEasternInput(form.get("cancel_until")) ?? closesAt;
    const paymentMode = str(form.get("payment_mode"));
    const status = str(form.get("status"));

    if (!title) return fail("Give the drop a name.");
    if (!DATE.test(pickupDate)) return fail("Pick the pickup date.");
    if ((winStart && !TIME.test(winStart)) || (winEnd && !TIME.test(winEnd)))
      return fail("Pickup times need hours and minutes.");
    if (winStart && winEnd && winEnd <= winStart) return fail("The pickup window ends before it starts.");
    if (!opensAt || !closesAt) return fail("Set when orders open and when they close.");
    if (closesAt <= opensAt) return fail("Orders have to close after they open.");
    if (!MODES.includes(paymentMode)) return fail("Choose how people pay.");

    const items: {
      product_id: string;
      price_override_cents: number | null;
      max_qty: number | null;
      sort: number;
    }[] = [];
    const picked = form
      .getAll("item")
      .map(String)
      .filter((v) => UUID.test(v));
    for (const [i, pid] of picked.entries()) {
      const price = dollarsToCents(form.get(`price_${pid}`));
      const maxRaw = str(form.get(`max_${pid}`));
      const max = maxRaw === "" ? null : Number(maxRaw);
      if (Number.isNaN(price)) return fail("A price on one of the items isn't a dollar amount.");
      if (max !== null && (!Number.isInteger(max) || max < 0 || max > 10000))
        return fail("A limit has to be a whole number (leave it empty for no limit).");
      items.push({ product_id: pid, price_override_cents: price, max_qty: max, sort: i });
    }

    const row = {
      title,
      basket_label: basketLabel,
      pickup_date: pickupDate,
      pickup_window_start: winStart || null,
      pickup_window_end: winEnd || null,
      opens_at: opensAt.toISOString(),
      closes_at: closesAt.toISOString(),
      cancel_until: (cancelUntil ?? closesAt).toISOString(),
      pickup_place: str(form.get("pickup_place"), 120) || "Pearl Bakery Farmstand",
      pickup_address: str(form.get("pickup_address"), 200) || "40960 Medley's Neck Rd, Leonardtown, MD 20650",
      payment_mode: paymentMode,
      tips_enabled: bool(form.get("tips_enabled")),
      intro: str(form.get("intro"), 600) || null,
      notes: str(form.get("notes"), 2000) || null,
      ...(status === "draft" || status === "scheduled" ? { status } : {}),
    };

    let dropId = id;
    if (id) {
      if (!UUID.test(id)) return fail("That drop doesn't exist.");
      // the status picker only moves a drop between draft and scheduled; a form left open in
      // another tab can never close or hide a drop that has since been opened
      const { data: cur } = await db().from("drops").select("status").eq("id", id).single();
      const { status: _picked, ...withoutStatus } = row as typeof row & { status?: string };
      const canPick = cur?.status === "draft" || cur?.status === "scheduled";
      const { error } = await db()
        .from("drops")
        .update(canPick ? row : withoutStatus)
        .eq("id", id);
      if (error) throw error;
    } else {
      const slug = await uniqueSlug(slugify(`${title} ${pickupDate}`));
      const { data, error } = await db()
        .from("drops")
        .insert({ ...row, slug, kind: "one_off", status: row.status ?? "draft" })
        .select("id")
        .single();
      if (error) throw error;
      dropId = data.id;
      createdId = data.id;
    }

    // items: keep the ones picked, drop the rest
    const keep = items.map((i) => i.product_id);
    let del = db().from("drop_items").delete().eq("drop_id", dropId);
    if (keep.length) del = del.not("product_id", "in", `(${keep.join(",")})`);
    const { error: e1 } = await del;
    if (e1) throw e1;
    if (items.length) {
      const { error: e2 } = await db()
        .from("drop_items")
        .upsert(
          items.map((i) => ({ ...i, drop_id: dropId })),
          { onConflict: "drop_id,product_id" },
        );
      if (e2) throw e2;
    }
    refreshEverything();
    return done(`Saved. ${items.length} item${items.length === 1 ? "" : "s"} on this drop.`);
  });
  if (createdId) redirect(`/admin/drops/${createdId}?created=1`);
  return result;
}

export async function setDropStatus(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    const to = str(form.get("to"));
    if (!UUID.test(id)) return fail("That drop doesn't exist.");
    const { data: d, error } = await db()
      .from("drops")
      .select("opens_at, closes_at, status")
      .eq("id", id)
      .single();
    if (error) throw error;
    const now = new Date();
    let patch: Record<string, unknown>;
    let message: string;
    switch (to) {
      case "open":
        if (new Date(d.closes_at) <= now)
          return fail("Its order-by time has passed. Set a later one first, then open it.");
        patch = { status: "open", ...(new Date(d.opens_at) > now ? { opens_at: now.toISOString() } : {}) };
        message = "Open. Customers can order now.";
        break;
      case "close":
        patch = { status: "closed" };
        message = "Closed. No new orders; existing orders are unchanged.";
        break;
      case "schedule":
        patch = { status: "scheduled" };
        message = "Scheduled. It opens and closes by itself at the times shown.";
        break;
      case "draft":
        patch = { status: "draft" };
        message = "Back to draft. It's hidden from the shop.";
        break;
      case "archive":
        patch = { status: "archived" };
        message = "Archived.";
        break;
      case "unarchive":
        patch = { status: "closed" };
        message = "Brought back as closed.";
        break;
      default:
        return fail("Unknown change.");
    }
    const { error: e2 } = await db().from("drops").update(patch).eq("id", id);
    if (e2) throw e2;
    refreshEverything();
    return done(message);
  });
}

export async function duplicateDrop(form: FormData) {
  await assertAdmin();
  const id = str(form.get("id"));
  if (!UUID.test(id)) return;
  const { data: d, error } = await db().from("drops").select("*, drop_items (*)").eq("id", id).single();
  if (error) throw error;
  const week = (iso: string) => new Date(new Date(iso).getTime() + 7 * 864e5).toISOString();
  const pickupDate = addDays(d.pickup_date, 7);
  const slug = await uniqueSlug(slugify(`${d.title} ${pickupDate}`));
  const { data: copy, error: e1 } = await db()
    .from("drops")
    .insert({
      slug,
      title: d.title,
      basket_label: d.basket_label,
      kind: d.kind,
      template_id: d.template_id,
      opens_at: week(d.opens_at),
      closes_at: week(d.closes_at),
      cancel_until: d.cancel_until ? week(d.cancel_until) : null,
      pickup_date: pickupDate,
      pickup_window_start: d.pickup_window_start,
      pickup_window_end: d.pickup_window_end,
      pickup_place: d.pickup_place,
      pickup_address: d.pickup_address,
      payment_mode: d.payment_mode,
      tips_enabled: d.tips_enabled,
      intro: d.intro,
      notes: d.notes,
      status: "draft",
    })
    .select("id")
    .single();
  if (e1) throw e1;
  const items = (d.drop_items ?? []).map((i: Record<string, unknown>) => ({ ...i, drop_id: copy.id }));
  if (items.length) {
    const { error: e2 } = await db().from("drop_items").insert(items);
    if (e2) throw e2;
  }
  refreshEverything();
  redirect(`/admin/drops/${copy.id}?created=copy`);
}

export async function newDropFromTemplate(_prev: ActionState, form: FormData): Promise<ActionState> {
  let goTo: string | null = null;
  const result = await adminAction(async () => {
    const templateId = str(form.get("template_id"));
    const pickupDate = str(form.get("pickup_date"));
    if (!UUID.test(templateId)) return fail("Choose a template.");
    if (!DATE.test(pickupDate)) return fail("Pick the pickup date.");
    const { data: t, error } = await db()
      .from("drop_templates")
      .select(TEMPLATE_SELECT)
      .eq("id", templateId)
      .single();
    if (error) throw error;
    const tpl = t as TemplateRow;
    if (new Date(`${pickupDate}T12:00:00Z`).getUTCDay() !== tpl.pickup_weekday)
      return fail("That date isn't on the template's pickup day.");
    const made = await createDropFromTemplate(tpl, pickupDate, "draft");
    if (!made.id) return fail("Couldn't make it. Please try again.");
    refreshEverything();
    goTo = `/admin/drops/${made.id}${made.created ? "?created=1" : "?exists=1"}`;
    return done("Made.");
  });
  if (goTo) redirect(goTo);
  return result;
}

/** "Tell your subscribers?" after a drop opens. */
export async function announceDrop(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const dropId = str(form.get("drop_id"));
    const subject = str(form.get("subject"), 150);
    const body = str(form.get("body"), 2000);
    const channels = pickChannels(form);
    if (!UUID.test(dropId)) return fail("That drop doesn't exist.");
    if (!subject || !body) return fail("Write a subject and a message.");
    if (!channels.length) return fail("Choose email, text or both.");
    return send({ dropId, kind: "orders_open", subject, body, channels }, async () => {
      await db().from("drops").update({ announced_at: new Date().toISOString() }).eq("id", dropId);
    });
  });
}

export async function skipAnnouncement(form: FormData) {
  await assertAdmin();
  const id = str(form.get("drop_id"));
  if (!UUID.test(id)) return;
  await db().from("drops").update({ announced_at: new Date().toISOString() }).eq("id", id);
  refreshEverything();
}

/** "Running late" (or any update) to everyone picking up from these drops. */
export async function messagePickup(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const dropIds = form
      .getAll("drop_id")
      .map(String)
      .filter((v) => UUID.test(v));
    const subject = str(form.get("subject"), 150);
    const body = str(form.get("body"), 2000);
    const channels = pickChannels(form);
    if (!dropIds.length) return fail("There's no pickup to message.");
    if (!subject || !body) return fail("Write a subject and a message.");
    if (!channels.length) return fail("Choose email, text or both.");
    let total: ActionState = null;
    for (const dropId of dropIds)
      total = await send({ dropId, kind: "running_late", subject, body, channels });
    return total;
  });
}

/** Email if ticked; text only if ticked and a texting number is connected. */
function pickChannels(form: FormData) {
  return [
    ...(bool(form.get("email")) ? ["email"] : []),
    ...(bool(form.get("sms")) && twilioConfig().ready ? ["sms"] : []),
  ];
}

async function send(
  a: { dropId: string; kind: string; subject: string; body: string; channels: string[] },
  after?: () => Promise<void>,
): Promise<ActionState> {
  const { data, error } = await db()
    .from("announcements")
    .insert({ drop_id: a.dropId, kind: a.kind, subject: a.subject, body: a.body, channels: a.channels })
    .select("id")
    .single();
  if (error) throw error;
  const r = await sendAnnouncement(data.id);
  await after?.();
  refreshEverything();
  const parts = [
    `${r.emails} email${r.emails === 1 ? "" : "s"}`,
    ...(a.channels.includes("sms") ? [`${r.texts} text${r.texts === 1 ? "" : "s"}`] : []),
  ];
  if (r.emails + r.texts === 0 && r.skipped > 0)
    return done(
      `Saved, but nothing went out: email isn't connected yet (${r.skipped} waiting). It's logged on each person's record.`,
    );
  if (r.emails + r.texts + r.skipped === 0) return done("Nobody to send to yet.");
  return done(`Sent: ${parts.join(" and ")}.`);
}
