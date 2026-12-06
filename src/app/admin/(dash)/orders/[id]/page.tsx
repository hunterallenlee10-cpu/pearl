import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getOrder } from "@/lib/admin-data";
import { formatDeadlineShort, formatPickup } from "@/lib/time";
import { formatMoneyExact } from "@/lib/pricing";
import { formatPhone } from "@/lib/contact";
import { Badge, Card, PageTitle } from "@/components/admin/bits";
import { OrderActions } from "@/components/admin/OrderActions";

export const metadata = { title: "Order" };

const KIND: Record<string, string> = {
  order_confirmation: "Order confirmation",
  new_order_alert: "New order alert to you",
  pickup_reminder_evening: "Pickup reminder (evening before)",
  pickup_reminder_morning: "Pickup reminder (morning of)",
  cancellation: "Cancellation",
  cancellation_alert: "Cancellation alert to you",
};

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const found = await getOrder(id);
  if (!found) notFound();
  const { order: o, messages } = found;
  const unpaid = o.paymentMethod === "at_pickup" && !o.paidAt;
  return (
    <>
      <p className="mb-2">
        <Link href={`/admin/orders?drop=${o.drop.id}`} className="underline underline-offset-2">
          Orders
        </Link>
      </p>
      <PageTitle
        title={o.number}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge status={o.status} /> {o.drop.title}, pickup{" "}
            {formatPickup(o.drop.pickupDate, o.drop.pickupWindowStart, o.drop.pickupWindowEnd)}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="font-display text-crust mb-3 text-2xl">Items</h2>
            <table className="w-full">
              <caption className="sr-only">Items in {o.number}</caption>
              <thead className="sr-only">
                <tr>
                  <th>Item</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody className="divide-crust/10 divide-y">
                {o.items.map((i, n) => (
                  <tr key={n}>
                    <td className="py-2">
                      {i.qty} × {i.name}
                      {i.options.length ? (
                        <span className="text-crust-soft block text-sm">{i.options.join(", ")}</span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {formatMoneyExact(i.unitCents * i.qty)}
                    </td>
                  </tr>
                ))}
                {o.tipCents ? (
                  <tr>
                    <td className="py-2">Tip</td>
                    <td className="py-2 text-right">{formatMoneyExact(o.tipCents)}</td>
                  </tr>
                ) : null}
                <tr className="font-semibold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right">{formatMoneyExact(o.totalCents)}</td>
                </tr>
                {o.refundedCents ? (
                  <tr>
                    <td className="py-2">Refunded</td>
                    <td className="py-2 text-right">{formatMoneyExact(o.refundedCents)}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p className="text-crust-soft mt-3">
              {o.paymentMethod === "online"
                ? "Paid by card online."
                : unpaid
                  ? "Pays at pickup (cash, Venmo or PayPal)."
                  : `Paid at pickup${o.paidAt ? `, marked ${formatDeadlineShort(new Date(o.paidAt))}` : ""}.`}
            </p>
            {o.notes ? <p className="bg-parchment mt-3 rounded-xl p-3">Note: “{o.notes}”</p> : null}
          </Card>
          <Card>
            <h2 className="font-display text-crust mb-3 text-2xl">Actions</h2>
            <OrderActions id={o.id} status={o.status} unpaid={unpaid} card={o.paymentMethod === "online"} />
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <h2 className="font-display text-crust mb-2 text-2xl">Customer</h2>
            <p className="font-semibold">
              <Link href={`/admin/people/${o.customer.id}`} className="underline underline-offset-2">
                {o.customer.name || "No name"}
              </Link>
            </p>
            {o.customer.email ? (
              <p>
                <a href={`mailto:${o.customer.email}`} className="underline underline-offset-2">
                  {o.customer.email}
                </a>
              </p>
            ) : null}
            {o.customer.phone ? (
              <p>
                <a href={`tel:${o.customer.phone}`} className="underline underline-offset-2">
                  {formatPhone(o.customer.phone)}
                </a>
              </p>
            ) : null}
            <p className="text-crust-soft mt-2 text-sm">
              Ordered {formatDeadlineShort(new Date(o.createdAt))}.{" "}
              {o.smsReminder ? "Asked for a text reminder." : "No text reminder."}
            </p>
            {o.cancelledAt ? (
              <p className="text-crust-soft text-sm">
                Cancelled {formatDeadlineShort(new Date(o.cancelledAt))}
                {o.cancelledReason === "customer"
                  ? " by the customer"
                  : o.cancelledReason === "baker"
                    ? " by you"
                    : o.cancelledReason === "payment_expired"
                      ? " (payment never finished)"
                      : ""}
                .
              </p>
            ) : null}
          </Card>
          <Card>
            <h2 className="font-display text-crust mb-2 text-2xl">Emails and texts</h2>
            {messages.length ? (
              <ul className="space-y-2 text-sm">
                {messages.map((m) => (
                  <li key={m.id}>
                    <span className="font-semibold">{KIND[m.kind] ?? m.kind}</span> (
                    {m.channel === "sms" ? "text" : "email"}){" "}
                    <span className="text-crust-soft">
                      {m.status === "sent"
                        ? "sent"
                        : m.status === "skipped"
                          ? "not sent: not connected yet"
                          : "failed"}
                      , {formatDeadlineShort(new Date(m.created_at))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-crust-soft">None yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
