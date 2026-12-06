import "server-only";
import Stripe from "stripe";
import { stripeConfig } from "./config";

// Stripe Checkout only: the card form is Stripe's own page, so card details never touch this site.
// stripeConfig() refuses live keys unless the owner has approved going live.

let client: Stripe | null = null;
let clientKey = "";

export function stripe(): Stripe {
  const cfg = stripeConfig();
  if (!cfg.ready) throw new Error("Card payments are not connected");
  if (client && clientKey === cfg.key + cfg.apiBase) return client;
  const opts: Stripe.StripeConfig = {
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: "Pearl Bakery Order Window" },
  };
  if (cfg.apiBase) {
    // local tests only: a fake Stripe server
    const u = new URL(cfg.apiBase);
    opts.host = u.hostname;
    opts.port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
    opts.protocol = u.protocol.replace(":", "") as "http" | "https";
  }
  client = new Stripe(cfg.key, opts);
  clientKey = cfg.key + cfg.apiBase;
  return client;
}

/** Verify a webhook delivery. Throws if the signature doesn't match. */
export function verifyWebhook(body: string, signature: string | null): Stripe.Event {
  const { webhookSecret } = stripeConfig();
  if (!webhookSecret) throw new Error("STRIPE_WEBHOOK_SECRET is not set");
  if (!signature) throw new Error("Missing Stripe-Signature header");
  return Stripe.webhooks.constructEvent(body, signature, webhookSecret);
}

export type CheckoutLine = { name: string; description?: string; unitCents: number; qty: number };

export async function createCheckoutSession(args: {
  groupId: string;
  token: string;
  orderNumbers: string[];
  email: string;
  lines: CheckoutLine[];
  tipCents: number;
  origin: string;
}) {
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = args.lines.map((l) => ({
    quantity: l.qty,
    price_data: {
      currency: "usd",
      unit_amount: l.unitCents,
      product_data: { name: l.name, ...(l.description ? { description: l.description } : {}) },
    },
  }));
  if (args.tipCents > 0)
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: args.tipCents,
        product_data: { name: "Tip for the baker" },
      },
    });
  const metadata = { checkout_group: args.groupId, orders: args.orderNumbers.join(",") };
  return stripe().checkout.sessions.create(
    {
      mode: "payment",
      line_items: lineItems,
      customer_email: args.email,
      client_reference_id: args.groupId,
      metadata,
      payment_intent_data: { metadata, description: `Pearl Bakery ${args.orderNumbers.join(", ")}` },
      // Stripe's shortest allowed expiry; the stock hold in the database lasts a little longer
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${args.origin}/pre-order/thanks?ref=${args.token}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${args.origin}/pre-order/checkout?cancelled=${args.token}`,
    },
    { idempotencyKey: `checkout-${args.groupId}` },
  );
}

export async function refundPayment(paymentIntent: string, amountCents: number, orderId: string) {
  return stripe().refunds.create(
    { payment_intent: paymentIntent, amount: amountCents, metadata: { order_id: orderId } },
    { idempotencyKey: `refund-${orderId}-${amountCents}` },
  );
}

/** A one-off Stripe payment link for a quote's deposit (cake builder and custom requests). */
export async function createDepositLink(args: { quoteId: string; amountCents: number; label: string }) {
  const price = await stripe().prices.create(
    { currency: "usd", unit_amount: args.amountCents, product_data: { name: args.label } },
    { idempotencyKey: `deposit-price-${args.quoteId}-${args.amountCents}` },
  );
  return stripe().paymentLinks.create(
    {
      line_items: [{ price: price.id, quantity: 1 }],
      metadata: { quote_id: args.quoteId },
      payment_intent_data: { metadata: { quote_id: args.quoteId } },
      after_completion: {
        type: "hosted_confirmation",
        hosted_confirmation: {
          custom_message: "Thank you! Your date is held. I'll be in touch about the details.",
        },
      },
    },
    { idempotencyKey: `deposit-link-${args.quoteId}-${args.amountCents}` },
  );
}
