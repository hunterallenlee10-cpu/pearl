import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { dropsOnDate, listOrders, nextPickupDate, listDrops } from "@/lib/admin-data";
import { bakeOptionsText, bakeTotals } from "@/lib/bake";
import { easternDate, formatPickup, formatPickupDay, formatDeadlineShort } from "@/lib/time";
import { formatMoney } from "@/lib/pricing";
import { twilioConfig } from "@/lib/config";
import { Badge, Card, Empty, PageTitle } from "@/components/admin/bits";
import { PickupList, type PickupRow } from "@/components/admin/PickupList";
import { MessageForm } from "@/components/admin/MessageForm";
import { messagePickup } from "@/app/admin/actions/drops";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  await requireAdmin();
  const now = new Date();
  const date = await nextPickupDate(now);
  const allDrops = await listDrops({}, now);
  const open = allDrops.filter((d) => d.status === "open");
  const waiting = allDrops.filter((d) => d.status === "open" && !d.announcedAt);

  if (!date)
    return (
      <>
        <PageTitle title="Today" sub="No pickups coming up." />
        <Empty>
          Nothing scheduled yet.{" "}
          <Link href="/admin/drops" className="underline">
            Set up a drop
          </Link>
          .
        </Empty>
      </>
    );

  const drops = await dropsOnDate(date, now);
  const orders = await listOrders({ pickupDate: date, show: "active" });
  const isToday = date === easternDate(now);
  const totals = bakeTotals(
    orders.flatMap((o) => o.items.map((i) => ({ name: i.name, options: i.options, qty: i.qty }))),
  );
  const pickedUp = orders.filter((o) => o.status === "picked_up").length;
  const toCollect = orders
    .filter((o) => o.paymentMethod === "at_pickup" && !o.paidAt)
    .reduce((n, o) => n + o.totalCents, 0);
  const rows: PickupRow[] = orders
    .map((o) => ({
      id: o.id,
      number: o.number,
      name: o.customer.name,
      status: o.status,
      unpaid: o.paymentMethod === "at_pickup" && !o.paidAt,
      totalCents: o.totalCents,
      items: o.items.map((i) => ({ qty: i.qty, name: i.name, options: i.options.join(", ") })),
      notes: o.notes,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const window = drops[0]
    ? formatPickup(date, drops[0].pickupWindowStart, drops[0].pickupWindowEnd)
    : formatPickupDay(date);

  return (
    <>
      <PageTitle
        title={isToday ? "Today's pickup" : "Next pickup"}
        sub={
          <>
            {window} · {drops.map((d) => d.title).join(" and ")}
          </>
        }
      />

      {waiting.length === 1 ? (
        <p className="bg-kraft mb-4 rounded-xl p-4">
          <strong>{waiting[0].title}</strong> is open and your subscribers haven&apos;t heard yet.{" "}
          <Link
            href={`/admin/drops/${waiting[0].id}#tell`}
            className="font-semibold underline underline-offset-2"
          >
            Tell them
          </Link>
        </p>
      ) : waiting.length > 1 ? (
        <div className="bg-kraft mb-4 rounded-xl p-4">
          <p>
            <strong>{waiting.length} open drops</strong> haven&apos;t been announced to your subscribers yet:
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
            {waiting.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/admin/drops/${d.id}#tell`}
                  className="font-semibold underline underline-offset-2"
                >
                  Tell them about {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <dl className="mb-6 grid grid-cols-3 gap-3">
        {[
          ["Orders", String(orders.length)],
          ["Picked up", `${pickedUp} of ${orders.length}`],
          ["To collect", formatMoney(toCollect)],
        ].map(([k, v]) => (
          <div key={k} className="admin-card p-4">
            <dt className="text-crust-soft text-sm">{k}</dt>
            <dd className="font-display text-crust text-2xl sm:text-3xl">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h2 className="font-display text-crust mb-3 text-2xl">Pickup list</h2>
          {rows.length ? <PickupList rows={rows} /> : <Empty>No orders for this pickup yet.</Empty>}
        </Card>
        <div className="space-y-6">
          <Card>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-crust text-2xl">Bake list</h2>
              <Link href={`/admin/bake?date=${date}`} className="font-semibold underline underline-offset-2">
                Full list and print
              </Link>
            </div>
            {totals.length ? (
              <ul className="space-y-2">
                {totals.map((t) => (
                  <li key={t.name} className="flex gap-3">
                    <span className="font-display text-crust w-8 shrink-0 text-right text-2xl leading-none">
                      {t.qty}
                    </span>
                    <span>
                      <span className="font-semibold">{t.name}</span>
                      {t.options.length ? (
                        <span className="text-crust-soft block text-sm">{bakeOptionsText(t)}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-crust-soft">Nothing to bake yet.</p>
            )}
          </Card>
          {orders.length ? (
            <Card>
              <h2 className="font-display text-crust mb-1 text-2xl">Message everyone picking up</h2>
              <p className="text-crust-soft mb-3">Goes to the {orders.length} customers on this pickup.</p>
              <MessageForm
                action={messagePickup}
                hidden={{ drop_id: drops.map((d) => d.id) }}
                subject="Running a little late today"
                body={
                  "I'm running about 30 minutes behind on today's pickup. Your order is safe and will be ready soon. Thank you for your patience!"
                }
                smsReady={twilioConfig().ready}
                submitLabel="Send to everyone"
              />
            </Card>
          ) : null}
          {open.length ? (
            <Card>
              <h2 className="font-display text-crust mb-2 text-2xl">Open now</h2>
              <ul className="space-y-2">
                {open.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/admin/drops/${d.id}`}
                      className="font-semibold underline underline-offset-2"
                    >
                      {d.title}
                    </Link>
                    <span className="text-crust-soft text-sm">
                      {d.orderCount} {d.orderCount === 1 ? "order" : "orders"} · closes{" "}
                      {formatDeadlineShort(new Date(d.closesAt))}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {drops.length ? (
            <p className="text-crust-soft text-sm">
              {drops.map((d) => (
                <span key={d.id} className="mr-3 inline-flex items-center gap-1.5">
                  {d.title} <Badge status={d.status} kind="drop" />
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
