import { revalidateTag } from "next/cache";
import type Stripe from "stripe";
import { db, dbReady } from "@/lib/supabase/server";
import { stripeConfig } from "@/lib/config";
import { verifyWebhook } from "@/lib/stripe";
import { confirmGroup, releaseGroup } from "@/lib/orders";
import { SHOP_TAG } from "@/lib/drops";

// Stripe tells us when a checkout is paid or expires. The signature is checked on every delivery,
// and every handler is safe to run twice (Stripe retries, and the thanks page may confirm first).

export const dynamic = "force-dynamic";

const paymentIntentOf = (s: Stripe.Checkout.Session) =>
  typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);

async function alreadyProcessed(id: string) {
  const { data } = await db().from("processed_events").select("id").eq("id", id).maybeSingle();
  return !!data;
}

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object;
      // a cake deposit paid through a payment link
      if (s.payment_link) {
        const link = typeof s.payment_link === "string" ? s.payment_link : s.payment_link.id;
        if (s.payment_status === "paid")
          await db()
            .from("quote_requests")
            .update({ status: "deposit_paid" })
            .eq("stripe_payment_link_id", link);
        return;
      }
      const group = s.metadata?.checkout_group;
      if (!group) return;
      if (s.payment_status === "paid") await confirmGroup(group, paymentIntentOf(s));
      return;
    }
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed": {
      const group = event.data.object.metadata?.checkout_group;
      if (group) await releaseGroup(group);
      return;
    }
    default:
      return;
  }
}

export async function POST(req: Request) {
  if (!stripeConfig().ready || !dbReady())
    return new Response("Card payments are not connected", { status: 503 });
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = verifyWebhook(body, req.headers.get("stripe-signature"));
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  try {
    if (await alreadyProcessed(event.id)) return Response.json({ received: true, duplicate: true });
    await handle(event);
    await db()
      .from("processed_events")
      .upsert(
        { id: event.id, source: "stripe", type: event.type },
        { onConflict: "id", ignoreDuplicates: true },
      );
    revalidateTag(SHOP_TAG, "max");
    return Response.json({ received: true });
  } catch (e) {
    // a 500 makes Stripe retry later
    console.error("stripe webhook failed", event.type, (e as Error).message);
    return new Response("Webhook handler failed", { status: 500 });
  }
}
