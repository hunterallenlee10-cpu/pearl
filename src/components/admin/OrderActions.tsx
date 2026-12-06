"use client";

import { useActionState } from "react";
import { cancelFromDashboard, markPaid, togglePickedUp } from "@/app/admin/actions/orders";
import { ConfirmSubmit, Status, Submit } from "./ui";

export function OrderActions({
  id,
  status,
  unpaid,
  card,
}: {
  id: string;
  status: string;
  unpaid: boolean;
  card: boolean;
}) {
  const [s1, pick] = useActionState(togglePickedUp, null);
  const [s2, pay] = useActionState(markPaid, null);
  const [s3, cancel] = useActionState(cancelFromDashboard, null);
  const active = ["paid", "pay_at_pickup", "picked_up"].includes(status);
  const cancellable = ["paid", "pay_at_pickup", "pending_payment"].includes(status);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {active ? (
          <form action={pick}>
            <input type="hidden" name="id" value={id} />
            <Submit className={`btn ${status === "picked_up" ? "btn-secondary" : "btn-primary"}`} pending="…">
              {status === "picked_up" ? "Undo picked up" : "Mark picked up"}
            </Submit>
          </form>
        ) : null}
        {unpaid && active ? (
          <form action={pay}>
            <input type="hidden" name="id" value={id} />
            <Submit className="btn btn-secondary" pending="…">
              Mark paid at pickup
            </Submit>
          </form>
        ) : null}
        {cancellable ? (
          <form action={cancel}>
            <input type="hidden" name="id" value={id} />
            <ConfirmSubmit
              confirm={
                card && status === "paid" ? "Cancel and refund the card in full?" : "Cancel this order?"
              }
              pending="Cancelling…"
            >
              {card && status === "paid" ? "Cancel and refund" : "Cancel order"}
            </ConfirmSubmit>
          </form>
        ) : null}
      </div>
      <Status state={s1 ?? s2 ?? s3} />
    </div>
  );
}
