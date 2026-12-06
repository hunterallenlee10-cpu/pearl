"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { basket } from "@/lib/basket-store";
import { cancelMyOrder, type CancelState } from "@/app/actions/checkout";

/** Back from Stripe: the basket has been paid for, so empty it. */
export function ClearBasket() {
  useEffect(() => {
    basket.clear();
    try {
      sessionStorage.removeItem("pearl:checkout-details:v1");
    } catch {}
  }, []);
  return null;
}

/** Stripe's confirmation can lag by a few seconds: look again a few times. */
export function WaitForPayment() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      router.refresh();
      if (n >= 10) window.clearInterval(id);
    }, 3000);
    return () => window.clearInterval(id);
  }, [router]);
  return null;
}

export function CancelOrder({
  token,
  orderId,
  number,
  paidOnline,
}: {
  token: string;
  orderId: string;
  number: string;
  paidOnline: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelMyOrder, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  if (state?.ok)
    return (
      <p role="status" className="font-semibold">
        {state.message}
      </p>
    );
  if (!asking)
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-11 font-semibold underline underline-offset-4"
      >
        Cancel or change<span className="sr-only"> order {number}</span>
      </button>
    );
  return (
    <form action={action} className="bg-flour/70 space-y-3 rounded-xl p-4">
      <input type="hidden" name="ref" value={token} />
      <input type="hidden" name="order" value={orderId} />
      <p>
        Cancel order {number}?{" "}
        {paidOnline ? "You'll get a full refund to your card." : "Nothing has been charged."} To change it,
        cancel and order again.
      </p>
      {state && !state.ok && (
        <p role="alert" className="font-semibold text-[#a3402a]">
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          {pending ? "Cancelling…" : "Yes, cancel it"}
        </button>
        <button type="button" onClick={() => setAsking(false)} className="btn btn-secondary">
          Keep my order
        </button>
      </div>
    </form>
  );
}
