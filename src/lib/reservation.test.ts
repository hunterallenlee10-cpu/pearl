// Runs against the local Supabase stack (npm run db:start). Skips when it isn't configured.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function reachable() {
  if (!url || !service) return false;
  try {
    const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: service } });
    return r.ok;
  } catch {
    return false;
  }
}
const live = await reachable();
const suite = live ? describe : describe.skip;

suite("stock reservations in Postgres", () => {
  let sb: SupabaseClient;
  let dropId: string;
  let productId: string;
  const slug = `race-test-${Date.now()}`;

  beforeAll(async () => {
    sb = createClient(url!, service!, { auth: { persistSession: false } });
    const p = await sb
      .from("products")
      .insert({ slug, name: "Race test loaf", base_price_cents: 1000, active: false })
      .select("id")
      .single();
    productId = p.data!.id;
    const d = await sb
      .from("drops")
      .insert({
        slug,
        title: "Race test",
        basket_label: "Test",
        status: "open",
        opens_at: new Date(Date.now() - 3_600_000).toISOString(),
        closes_at: new Date(Date.now() + 3_600_000).toISOString(),
        pickup_date: "2030-01-02",
        payment_mode: "both",
      })
      .select("id")
      .single();
    dropId = d.data!.id;
    await sb.from("drop_items").insert({ drop_id: dropId, product_id: productId, max_qty: 1 });
  });

  afterAll(async () => {
    if (!sb) return;
    const orders = await sb.from("orders").select("id, checkout_group").eq("drop_id", dropId);
    const groups = [...new Set((orders.data ?? []).map((o) => o.checkout_group))];
    await sb.from("orders").delete().eq("drop_id", dropId);
    if (groups.length) await sb.from("checkout_groups").delete().in("id", groups);
    await sb.from("drop_items").delete().eq("drop_id", dropId);
    await sb.from("drops").delete().eq("id", dropId);
    await sb.from("products").delete().eq("id", productId);
    await sb.from("customers").delete().like("email", `%@${slug}.test`);
  });

  const order = (who: string, method: "online" | "at_pickup" = "online") =>
    sb.rpc("place_order", {
      p_customer: { name: who, email: `${who}@${slug}.test` },
      p_lines: [
        {
          drop_id: dropId,
          product_id: productId,
          qty: 1,
          unit_price_cents: 1000,
          name_snapshot: "Race test loaf",
          options_snapshot: [],
        },
      ],
      p_payment_method: method,
      p_tip_cents: 0,
    });

  it("two buyers race for the last loaf: exactly one gets it", async () => {
    const [a, b] = await Promise.all([order("alice"), order("bob")]);
    const ok = [a, b].filter((r) => !r.error);
    const failed = [a, b].filter((r) => r.error);
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0].error!.message).toMatch(/^sold_out:/);
    const stock = await sb.from("drop_item_stock").select("remaining").eq("drop_id", dropId).single();
    expect(stock.data!.remaining).toBe(0);
  });

  it("releasing an abandoned checkout gives the loaf back", async () => {
    const held = await sb
      .from("orders")
      .select("checkout_group")
      .eq("drop_id", dropId)
      .eq("status", "pending_payment")
      .single();
    const released = await sb.rpc("release_checkout", { p_group: held.data!.checkout_group });
    expect(released.data).toBe(1);
    const again = await order("carol", "at_pickup");
    expect(again.error).toBeNull();
    expect(again.data.orders[0].number).toMatch(/^PB-\d{4,}$/);
  });

  it("an expired reservation stops holding stock even before the cron runs", async () => {
    await sb.from("orders").update({ status: "cancelled" }).eq("drop_id", dropId);
    const r = await order("dave");
    expect(r.error).toBeNull();
    await sb
      .from("orders")
      .update({ reservation_expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq("checkout_group", r.data.group_id);
    const stock = await sb.from("drop_item_stock").select("remaining").eq("drop_id", dropId).single();
    expect(stock.data!.remaining).toBe(1);
    const n = await sb.rpc("release_expired_reservations");
    expect(n.data).toBeGreaterThanOrEqual(1);
  });

  it("a closed drop refuses new orders", async () => {
    await sb.from("drops").update({ status: "closed" }).eq("id", dropId);
    const r = await order("erin", "at_pickup");
    expect(r.error?.message).toMatch(/^drop_closed:/);
    await sb.from("drops").update({ status: "open" }).eq("id", dropId);
  });
});

suite("privacy: the public (anon) key reads nothing", () => {
  it("cannot read orders, customers or order items, and cannot place orders", async () => {
    const pub = createClient(url!, anon!, { auth: { persistSession: false } });
    for (const t of [
      "orders",
      "customers",
      "order_items",
      "checkout_groups",
      "messages",
      "quote_requests",
      "products",
      "drops",
    ]) {
      const r = await pub.from(t).select("*").limit(1);
      expect(r.data ?? [], t).toHaveLength(0);
      expect(r.error, t).not.toBeNull();
    }
    const rpc = await pub.rpc("place_order", { p_customer: {}, p_lines: [], p_payment_method: "online" });
    expect(rpc.error).not.toBeNull();
  });
});
