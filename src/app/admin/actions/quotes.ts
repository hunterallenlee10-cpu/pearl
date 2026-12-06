"use server";

import { db } from "@/lib/supabase/server";
import { adminAction, refreshEverything } from "@/lib/admin-action";
import { dollarsToCents, done, fail, str, type ActionState } from "@/lib/admin-form";
import { stripeConfig } from "@/lib/config";
import { createDepositLink } from "@/lib/stripe";
import { sendEmail } from "@/lib/messaging";
import { quoteReply } from "@/lib/email/templates";
import { business } from "@/content/business";
import { formatMoneyExact } from "@/lib/pricing";

const UUID = /^[0-9a-f-]{36}$/;

/** Reply to a cake or custom request with a price, and optionally a deposit link (Stripe test mode). */
export async function replyToQuote(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    const message = str(form.get("message"), 4000);
    const quoted = dollarsToCents(form.get("price"));
    const deposit = dollarsToCents(form.get("deposit"));
    if (!UUID.test(id)) return fail("That request doesn't exist.");
    if (!message) return fail("Write a short reply.");
    if (Number.isNaN(quoted) || Number.isNaN(deposit))
      return fail("Prices are dollar amounts, like 45 or 45.50.");
    if (deposit !== null && deposit > 0 && deposit < 50)
      return fail("Stripe needs a deposit of at least $0.50.");
    if (deposit && quoted && deposit > quoted) return fail("The deposit is more than the price.");

    const { data: q, error } = await db()
      .from("quote_requests")
      .select("id, name, email, customer_id, kind, stripe_payment_link, deposit_cents")
      .eq("id", id)
      .single();
    if (error) throw error;

    let link: { url: string; id: string } | null = null;
    let note = "";
    if (deposit) {
      if (!stripeConfig().ready)
        note = " Card payments aren't connected, so the email asks them to pay the deposit at the stand.";
      else if (q.stripe_payment_link && q.deposit_cents === deposit)
        link = { url: q.stripe_payment_link, id: "" };
      else {
        const l = await createDepositLink({
          quoteId: q.id,
          amountCents: deposit,
          label: `Deposit: Pearl Bakery ${q.kind === "cake" ? "cinnamon roll cake" : "custom order"}`,
        });
        link = { url: l.url, id: l.id };
      }
    }
    const text =
      deposit && !link
        ? `${message}\n\nA deposit of ${formatMoneyExact(deposit)} holds your date. You can pay it at the stand (cash, Venmo or PayPal).`
        : message;
    const status = await sendEmail(
      q.email,
      quoteReply({
        name: q.name,
        message: text,
        quotedCents: quoted,
        depositCents: deposit,
        depositUrl: link?.url ?? null,
      }),
      { kind: "quote_reply", customerId: q.customer_id, replyTo: business.email },
    );
    const { error: e2 } = await db()
      .from("quote_requests")
      .update({
        status: "quoted",
        quoted_cents: quoted,
        deposit_cents: deposit,
        reply_message: text,
        replied_at: new Date().toISOString(),
        ...(link?.id ? { stripe_payment_link: link.url, stripe_payment_link_id: link.id } : {}),
      })
      .eq("id", id);
    if (e2) throw e2;
    refreshEverything();
    if (status === "skipped")
      return done(
        `Saved, but email isn't connected yet, so it didn't go out. Reply to ${q.email} from your own email for now.${note}`,
      );
    if (status === "failed")
      return fail("Saved, but the email didn't send. Please reply from your own email.");
    return done(`Sent to ${q.email}.${link ? " It includes the deposit link." : ""}${note}`);
  });
}

export async function setQuoteStatus(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    const status = str(form.get("status"));
    if (!UUID.test(id) || !["new", "declined", "done", "deposit_paid"].includes(status))
      return fail("Unknown change.");
    const { error } = await db().from("quote_requests").update({ status }).eq("id", id);
    if (error) throw error;
    refreshEverything();
    return done("Updated.");
  });
}
