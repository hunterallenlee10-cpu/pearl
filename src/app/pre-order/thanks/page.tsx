import type { Metadata } from "next";
import Link from "next/link";
import { PickupTicket } from "@/components/shop/PickupTicket";
import { CancelOrder, ClearBasket, WaitForPayment } from "@/components/shop/ThanksClient";
import { getCheckout, reconcileWithStripe, type OrderView } from "@/lib/orders";
import { dbReady } from "@/lib/supabase/server";
import { formatMoneyExact } from "@/lib/pricing";
import { formatDeadlineLong } from "@/lib/time";
import { business, maps } from "@/content/business";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const statusLine: Record<OrderView["status"], string> = {
  paid: "Paid",
  pay_at_pickup: "Pay at pickup: cash, Venmo or PayPal",
  pending_payment: "Waiting for payment",
  picked_up: "Picked up. Enjoy!",
  cancelled: "Cancelled",
  refunded: "Cancelled and refunded",
};

function OrderTicket({ order, token, at }: { order: OrderView; token: string; at: string }) {
  const confirmed = ["paid", "pay_at_pickup", "picked_up"].includes(order.status);
  const closed = order.status === "cancelled" || order.status === "refunded";
  return (
    <article aria-labelledby={`o-${order.id}`} className={closed ? "opacity-75" : ""}>
      <PickupTicket
        drop={order.drop}
        at={at}
        showCountdown={false}
        headingId={`o-${order.id}`}
        stamp={
          confirmed ? (
            <span className="stamp font-display pointer-events-none absolute top-[calc(50%-1rem)] right-3 px-2 py-1 text-base uppercase sm:top-[calc(50%+5.25rem)] sm:right-auto sm:left-1/2 sm:-ml-[3.25rem] sm:px-2 sm:text-base">
              Confirmed
            </span>
          ) : null
        }
        footer={
          <div className="mt-6 space-y-5">
            <p className="eyebrow text-wheat-ink">
              Order{" "}
              <span className="font-display text-crust text-lg tracking-normal normal-case">
                {order.number}
              </span>
            </p>
            <ul className="space-y-1.5">
              {order.items.map((i, k) => (
                <li key={k} className="flex justify-between gap-4">
                  <span>
                    {i.qty} × {i.name}
                    {i.options.length > 0 && (
                      <span className="text-crust-soft"> ({i.options.join(", ")})</span>
                    )}
                  </span>
                  <span className="shrink-0">{formatMoneyExact(i.unitCents * i.qty)}</span>
                </li>
              ))}
              {order.tipCents > 0 && (
                <li className="flex justify-between gap-4">
                  <span>Tip for the baker</span>
                  <span>{formatMoneyExact(order.tipCents)}</span>
                </li>
              )}
              <li className="border-crust/20 font-display flex justify-between gap-4 border-t pt-2 text-xl">
                <span>Total</span>
                <span>{formatMoneyExact(order.totalCents)}</span>
              </li>
            </ul>
            <p className="font-semibold">
              {statusLine[order.status]}
              {order.status === "refunded" &&
                order.refundedCents > 0 &&
                ` (${formatMoneyExact(order.refundedCents)})`}
            </p>
            {!closed && (
              <div className="no-print flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  href={`/pre-order/thanks/calendar?ref=${token}&order=${order.id}`}
                  className="btn btn-secondary min-h-11! px-5! py-2! text-sm"
                >
                  Add to calendar
                </a>
                <a
                  href={maps.google}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary min-h-11! px-5! py-2! text-sm"
                >
                  Directions <span aria-hidden>↗</span>
                </a>
              </div>
            )}
            {order.canCancel ? (
              <div className="no-print">
                <CancelOrder
                  token={token}
                  orderId={order.id}
                  number={order.number}
                  paidOnline={order.status === "paid" && order.paymentMethod === "online"}
                />
                <p className="text-crust-soft mt-1 text-sm">
                  Free cancellation until {formatDeadlineLong(new Date(order.drop.cancelUntil))}.
                </p>
              </div>
            ) : (
              !closed && (
                <p className="text-crust-soft text-sm">
                  Need to change something? The free cancellation window has passed, so please{" "}
                  <a
                    href={`mailto:${business.email}?subject=${encodeURIComponent(`Order ${order.number}`)}`}
                    className="underline"
                  >
                    email {business.email}
                  </a>
                  .
                </p>
              )
            )}
          </div>
        }
      />
    </article>
  );
}

export default async function ThanksPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; session_id?: string }>;
}) {
  const { ref, session_id } = await searchParams;
  let view = dbReady() ? await getCheckout(ref).catch(() => null) : null;
  if (view && session_id && (await reconcileWithStripe(view, session_id).catch(() => false)))
    view = await getCheckout(ref);
  const at = new Date().toISOString();

  if (!view || !view.orders.length)
    return (
      <section className="bg-parchment min-h-[60vh] pt-28 pb-20 md:pt-36">
        <div className="container-page max-w-2xl">
          <h1 className="display-md">We couldn&rsquo;t find that order.</h1>
          <p className="mt-5 text-lg">
            The link may be incomplete. Your confirmation email has the right one, or{" "}
            <a href={`mailto:${business.email}`} className="font-semibold underline">
              email {business.email}
            </a>{" "}
            and I&rsquo;ll look it up.
          </p>
          <Link href="/pre-order" className="btn btn-secondary mt-8">
            Back to the shop
          </Link>
        </div>
      </section>
    );

  const pending = view.orders.some((o) => o.status === "pending_payment");
  const allClosed = view.orders.every((o) => o.status === "cancelled" || o.status === "refunded");
  const first = view.customer.name.split(" ")[0];

  return (
    <section className="bg-parchment pt-28 pb-20 md:pt-36 md:pb-28">
      {session_id && !pending && <ClearBasket />}
      {pending && <WaitForPayment />}
      <div className="container-page max-w-4xl">
        <p className="eyebrow text-wheat-ink">Pre-order</p>
        <h1 className="display-md mt-3">
          {pending ? (
            <>
              Almost <em className="italic">there.</em>
            </>
          ) : allClosed ? (
            <>
              Order <em className="italic">cancelled.</em>
            </>
          ) : (
            <>
              Thank you{first ? `, ${first}` : ""}. <em className="italic">See you at pickup.</em>
            </>
          )}
        </h1>
        <p className="mt-5 max-w-2xl text-lg" role="status">
          {pending
            ? "Stripe is confirming your payment. This page updates on its own in a few seconds."
            : allClosed
              ? "Nothing more to do. Thanks for letting me know."
              : view.customer.email
                ? `A confirmation is on its way to ${view.customer.email}. Keep this page or that email to find your order.`
                : "Keep this page to find your order."}
        </p>
        {view.orders.length > 1 && !allClosed && (
          <p className="mt-3 text-lg">
            Your order is split into {view.orders.length} pickups, one ticket for each.
          </p>
        )}
        <div className="mt-10 space-y-10">
          {view.orders.map((o) => (
            <OrderTicket key={o.id} order={o} token={view.token} at={at} />
          ))}
        </div>
        <p className="text-crust-soft mt-10">
          Questions?{" "}
          <a href={`mailto:${business.email}`} className="text-crust font-semibold underline">
            Email {business.email}
          </a>
        </p>
      </div>
    </section>
  );
}
