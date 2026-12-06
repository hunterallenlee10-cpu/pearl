"use client";

import { useActionState } from "react";
import { replyToQuote, setQuoteStatus } from "@/app/admin/actions/quotes";
import { ActionForm, Status, Submit } from "./ui";

export function QuoteReply({
  id,
  first,
  stripeReady,
  replied,
}: {
  id: string;
  first: string;
  stripeReady: boolean;
  replied: boolean;
}) {
  return (
    <ActionForm action={replyToQuote} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="font-semibold">Price ($)</span> <span className="text-crust-soft">(optional)</span>
          <input name="price" inputMode="decimal" className="admin-field mt-1" />
        </label>
        <label>
          <span className="font-semibold">Deposit ($)</span>{" "}
          <span className="text-crust-soft">(optional)</span>
          <input name="deposit" inputMode="decimal" className="admin-field mt-1" />
        </label>
      </div>
      {!stripeReady ? (
        <p className="text-crust-soft text-sm">
          Card payments aren&apos;t connected, so a deposit is noted in the email as payable at the stand.
        </p>
      ) : (
        <p className="text-crust-soft text-sm">A deposit adds a secure Stripe payment link to the email.</p>
      )}
      <label className="block">
        <span className="font-semibold">Your reply</span>
        <textarea
          name="message"
          rows={4}
          required
          maxLength={4000}
          defaultValue={`Thank you for asking! I'd love to make this for you.`}
          className="admin-field mt-1"
          aria-label={`Reply to ${first}`}
        />
      </label>
      <Submit pending="Sending…">{replied ? "Send another reply" : "Send reply"}</Submit>
    </ActionForm>
  );
}

export function QuoteStatusButtons({ id, status }: { id: string; status: string }) {
  const [state, run] = useActionState(setQuoteStatus, null);
  const moves =
    status === "done" || status === "declined"
      ? [["new", "Reopen"]]
      : [
          ...(status === "quoted" ? [["deposit_paid", "Deposit paid"]] : []),
          ["done", "Mark done"],
          ["declined", "Decline"],
        ];
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {moves.map(([v, label]) => (
          <Submit
            key={v}
            name="status"
            value={v}
            className="btn btn-secondary min-h-11 px-4 text-sm"
            pending="…"
          >
            {label}
          </Submit>
        ))}
      </div>
      <Status state={state} />
    </form>
  );
}
