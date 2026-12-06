import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { dropsOnDate, listOrders, nextPickupDate, pickupDates } from "@/lib/admin-data";
import { bakeOptionsText, bakeTotals } from "@/lib/bake";
import { formatPickup, formatPickupDay, formatPickupDayShort } from "@/lib/time";
import { formatMoney } from "@/lib/pricing";
import { formatPhone } from "@/lib/contact";
import { Empty, FilterLinks } from "@/components/admin/bits";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata = { title: "Bake list" };

export default async function BakePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const dates = await pickupDates();
  const date =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : ((await nextPickupDate()) ?? dates[0]);
  const view = sp.view === "packing" ? "packing" : "bake";
  if (!date)
    return (
      <>
        <h1 className="font-display text-crust mb-6 text-4xl">Bake list</h1>
        <Empty>No pickups yet.</Empty>
      </>
    );
  const [drops, orders] = await Promise.all([
    dropsOnDate(date),
    listOrders({ pickupDate: date, show: "active" }),
  ]);
  const totals = bakeTotals(
    orders.flatMap((o) => o.items.map((i) => ({ name: i.name, options: i.options, qty: i.qty }))),
  );
  const pieces = totals.reduce((n, t) => n + t.qty, 0);
  const byCustomer = [...orders].sort((a, b) => a.customer.name.localeCompare(b.customer.name));
  const pickup = drops[0]
    ? formatPickup(date, drops[0].pickupWindowStart, drops[0].pickupWindowEnd)
    : formatPickupDay(date);

  return (
    <>
      <div data-admin-chrome className="mb-4 flex flex-wrap items-end gap-3">
        <form action="/admin/bake" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="view" value={view} />
          <div>
            <label htmlFor="date" className="font-semibold">
              Pickup day
            </label>
            <select id="date" name="date" defaultValue={date} className="admin-field mt-1">
              {dates.map((d) => (
                <option key={d} value={d}>
                  {formatPickupDayShort(d)}
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn-secondary">Show</button>
        </form>
        <div className="ml-auto">
          <PrintButton label={view === "packing" ? "Print packing list" : "Print bake list"} />
        </div>
      </div>
      <div data-admin-chrome>
        <FilterLinks
          label="View"
          options={[
            { value: "bake", label: "What to bake" },
            { value: "packing", label: "Packing by customer" },
          ]}
          current={view}
          hrefFor={(v) => `/admin/bake?date=${date}&view=${v}`}
        />
      </div>

      <article className="admin-card p-6 print:p-0 print:shadow-none">
        <header className="mb-4 border-b border-[rgb(91_58_36/0.15)] pb-3">
          <h1 className="font-display text-crust text-3xl print:text-2xl">
            {view === "packing" ? "Packing list" : "Bake list"}: {formatPickupDay(date)}
          </h1>
          <p className="text-crust-soft">
            {pickup} · {drops.map((d) => d.title).join(", ")} · {orders.length}{" "}
            {orders.length === 1 ? "order" : "orders"}
            {view === "bake" ? ` · ${pieces} ${pieces === 1 ? "item" : "items"}` : ""}
          </p>
        </header>
        {!orders.length ? (
          <p className="text-crust-soft">No orders for this day yet.</p>
        ) : view === "bake" ? (
          <ul className="divide-crust/10 divide-y text-lg print:text-base">
            {totals.map((t) => (
              <li
                key={t.name}
                className="flex min-h-14 break-inside-avoid items-center gap-4 py-2 print:min-h-0"
              >
                {/* a box to tick with a pen on the printed list */}
                <span aria-hidden className="size-6 shrink-0 rounded-md border-2 border-current" />
                <span className="font-display text-crust w-10 shrink-0 text-right text-3xl leading-none print:text-2xl">
                  {t.qty}
                </span>
                <span>
                  <strong>{t.name}</strong>
                  {t.options.length ? (
                    <span className="text-crust-soft block text-base">{bakeOptionsText(t)}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <ol className="divide-crust/15 divide-y">
            {byCustomer.map((o) => (
              <li key={o.id} className="break-inside-avoid py-3">
                <p className="flex flex-wrap justify-between gap-2">
                  <strong>{o.customer.name || o.customer.email}</strong>
                  <span>
                    {o.number}
                    {o.paymentMethod === "at_pickup" && !o.paidAt
                      ? ` · collect ${formatMoney(o.totalCents)}`
                      : " · paid"}
                    {o.status === "picked_up" ? " · picked up" : ""}
                  </span>
                </p>
                <ul className="mt-1">
                  {o.items.map((i, n) => (
                    <li key={n} className="flex gap-2">
                      <span
                        aria-hidden
                        className="mt-1 size-3.5 shrink-0 rounded-sm border-2 border-current"
                      />
                      {i.qty} × {i.name}
                      {i.options.length ? ` (${i.options.join(", ")})` : ""}
                    </li>
                  ))}
                </ul>
                {o.notes ? <p className="mt-1 text-sm italic">Note: {o.notes}</p> : null}
                {o.customer.phone ? (
                  <p className="text-crust-soft text-sm">{formatPhone(o.customer.phone)}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </article>
      <p data-admin-chrome className="mt-4">
        <Link href={`/admin/orders`} className="underline underline-offset-2">
          All orders
        </Link>
      </p>
    </>
  );
}
