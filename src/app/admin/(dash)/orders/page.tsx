import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { listDrops, listOrders } from "@/lib/admin-data";
import { formatPickupDayShort } from "@/lib/time";
import { formatMoney } from "@/lib/pricing";
import { Badge, Card, Empty, FilterLinks, PageTitle } from "@/components/admin/bits";

export const metadata = { title: "Orders" };

const SHOW = [
  { value: "active", label: "Active" },
  { value: "pay_at_pickup", label: "To collect" },
  { value: "picked_up", label: "Picked up" },
  { value: "cancelled", label: "Cancelled" },
  { value: "waiting", label: "Waiting for payment" },
  { value: "all", label: "All" },
];

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ drop?: string; show?: string; q?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const show = SHOW.some((s) => s.value === sp.show) ? sp.show! : "active";
  const dropId = sp.drop && /^[0-9a-f-]{36}$/.test(sp.drop) ? sp.drop : undefined;
  const q = (sp.q ?? "").slice(0, 80);
  const [orders, drops] = await Promise.all([listOrders({ dropId, show, q }), listDrops()]);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { drop: dropId, show, q: q || undefined, ...patch };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `?${p}`;
  };
  const total = orders.reduce((n, o) => n + o.totalCents - o.refundedCents, 0);
  const drop = drops.find((d) => d.id === dropId);

  return (
    <>
      <PageTitle
        title="Orders"
        sub={drop ? `${drop.title}, pickup ${formatPickupDayShort(drop.pickupDate)}` : "Every pickup"}
        action={
          <a href={`/admin/orders/export${qs({})}`} className="btn btn-secondary" download>
            Export CSV
          </a>
        }
      />
      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" action="/admin/orders">
        <input type="hidden" name="show" value={show} />
        <div>
          <label htmlFor="drop" className="sr-only">
            Drop
          </label>
          <select id="drop" name="drop" defaultValue={dropId ?? ""} className="admin-field">
            <option value="">All drops</option>
            {drops.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({formatPickupDayShort(d.pickupDate)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Name, email, phone or PB number"
            className="admin-field"
          />
        </div>
        <button className="btn btn-primary">Filter</button>
      </form>
      <FilterLinks
        label="Order status"
        options={SHOW}
        current={show}
        hrefFor={(v) => `/admin/orders${qs({ show: v })}`}
      />
      <p className="text-crust-soft mb-3">
        {orders.length} order{orders.length === 1 ? "" : "s"} · {formatMoney(total)}
        {show === "cancelled" ? " kept after refunds" : ""}
      </p>
      {orders.length ? (
        <Card className="p-0 sm:p-0">
          <ul className="divide-crust/10 divide-y">
            {orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="hover:bg-parchment flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 sm:px-6"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="block font-semibold">
                      {o.customer.name || o.customer.email}{" "}
                      <span className="text-crust-soft font-normal">{o.number}</span>
                    </span>
                    <span className="text-crust-soft block text-sm">
                      {o.drop.basketLabel}, {formatPickupDayShort(o.drop.pickupDate)} ·{" "}
                      {o.items.reduce((n, i) => n + i.qty, 0)} items
                    </span>
                  </span>
                  <span className="font-display text-lg">{formatMoney(o.totalCents)}</span>
                  <Badge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Empty>No orders match.</Empty>
      )}
    </>
  );
}
