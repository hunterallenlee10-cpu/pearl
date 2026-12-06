"use server";

import { db } from "@/lib/supabase/server";
import { adminAction, refreshEverything } from "@/lib/admin-action";
import { done, fail, str, type ActionState } from "@/lib/admin-form";
import { cancelOrderById } from "@/lib/orders";
import { formatMoneyExact } from "@/lib/pricing";

const UUID = /^[0-9a-f-]{36}$/;

/** Paid at pickup (cash, Venmo or PayPal). */
export async function markPaid(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    if (!UUID.test(id)) return fail("That order doesn't exist.");
    const now = new Date().toISOString();
    const { data: o, error } = await db().from("orders").select("status, paid_at").eq("id", id).single();
    if (error) throw error;
    if (o.status === "pay_at_pickup") {
      const { error: e } = await db().from("orders").update({ status: "paid", paid_at: now }).eq("id", id);
      if (e) throw e;
    } else if (o.status === "picked_up" && !o.paid_at) {
      const { error: e } = await db().from("orders").update({ paid_at: now }).eq("id", id);
      if (e) throw e;
    } else return fail("This order is already paid or isn't active.");
    refreshEverything();
    return done("Marked paid.");
  });
}

/** Picked up, or undo a mistaken tap. */
export async function togglePickedUp(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    if (!UUID.test(id)) return fail("That order doesn't exist.");
    const { data: o, error } = await db()
      .from("orders")
      .select("status, payment_method, paid_at")
      .eq("id", id)
      .single();
    if (error) throw error;
    if (o.status === "paid" || o.status === "pay_at_pickup") {
      const { error: e } = await db()
        .from("orders")
        .update({ status: "picked_up", picked_up_at: new Date().toISOString() })
        .eq("id", id);
      if (e) throw e;
      refreshEverything();
      return done("Picked up.");
    }
    if (o.status === "picked_up") {
      const back = o.paid_at || o.payment_method === "online" ? "paid" : "pay_at_pickup";
      const { error: e } = await db()
        .from("orders")
        .update({ status: back, picked_up_at: null })
        .eq("id", id);
      if (e) throw e;
      refreshEverything();
      return done("Undone: not picked up yet.");
    }
    return fail("This order isn't active.");
  });
}

/** Cancel from the dashboard: card payments are refunded in full, no cut-off. */
export async function cancelFromDashboard(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    if (!UUID.test(id)) return fail("That order doesn't exist.");
    const { data: o } = await db()
      .from("orders")
      .select("status, payment_method, paid_at")
      .eq("id", id)
      .single();
    const r = await cancelOrderById(id, "baker");
    if (!r.ok) return fail(r.message);
    refreshEverything();
    if (r.refundedCents > 0)
      return done(`Cancelled and refunded ${formatMoneyExact(r.refundedCents)} to their card.`);
    if (o?.payment_method === "at_pickup" && o.paid_at)
      return done("Cancelled. They paid at pickup, so return that money yourself.");
    return done("Cancelled. The customer gets an email.");
  });
}
