import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { listDrops, listTemplates } from "@/lib/admin-data";
import { easternDate, easternParts, formatDeadlineShort, formatPickup } from "@/lib/time";
import { Badge, Card, Empty, PageTitle } from "@/components/admin/bits";
import { DropCalendar } from "@/components/admin/DropCalendar";
import { ActionForm, Submit } from "@/components/admin/ui";
import { newDropFromTemplate } from "@/app/admin/actions/drops";
import type { AdminDrop } from "@/lib/admin-data";

export const metadata = { title: "Drops" };

function DropRow({ d }: { d: AdminDrop }) {
  return (
    <li>
      <Link
        href={`/admin/drops/${d.id}`}
        className="hover:bg-parchment flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-3"
      >
        <span className="min-w-0 flex-1 basis-60">
          <span className="block font-semibold">{d.title}</span>
          <span className="text-crust-soft text-sm">
            Pickup {formatPickup(d.pickupDate, d.pickupWindowStart, d.pickupWindowEnd, true)} · order by{" "}
            {formatDeadlineShort(new Date(d.closesAt))}
          </span>
        </span>
        <span className="text-crust-soft text-sm">
          {d.orderCount} order{d.orderCount === 1 ? "" : "s"} · {d.itemCount} item
          {d.itemCount === 1 ? "" : "s"}
        </span>
        <Badge status={d.status} kind="drop" />
      </Link>
    </li>
  );
}

export default async function DropsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  await requireAdmin();
  const { archived } = await searchParams;
  const now = new Date();
  const today = easternDate(now);
  const [drops, templates] = await Promise.all([
    listDrops({ archived: archived === "1" }, now),
    listTemplates(),
  ]);
  const upcoming = drops
    .filter((d) => d.pickupDate >= today)
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
  const past = drops.filter((d) => d.pickupDate < today);
  const p = easternParts(now);
  const next = p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 };

  return (
    <>
      <PageTitle
        title={archived === "1" ? "Archived drops" : "Drops"}
        sub="Each drop is one pickup: its menu, its times and its orders."
        action={
          <Link href="/admin/drops/new" className="btn btn-primary">
            New drop
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="font-display text-crust mb-2 text-2xl">Coming up</h2>
            {upcoming.length ? (
              <ul>
                {upcoming.map((d) => (
                  <DropRow key={d.id} d={d} />
                ))}
              </ul>
            ) : (
              <Empty>No upcoming drops.</Empty>
            )}
          </Card>
          {past.length ? (
            <Card>
              <h2 className="font-display text-crust mb-2 text-2xl">Past</h2>
              <ul>
                {past.map((d) => (
                  <DropRow key={d.id} d={d} />
                ))}
              </ul>
            </Card>
          ) : null}
          <p>
            <Link
              href={archived === "1" ? "/admin/drops" : "/admin/drops?archived=1"}
              className="underline underline-offset-2"
            >
              {archived === "1" ? "Back to current drops" : "See archived drops"}
            </Link>
          </p>
        </div>
        <div className="space-y-6">
          {templates.length ? (
            <Card>
              <h2 className="font-display text-crust mb-1 text-2xl">From the weekly template</h2>
              <p className="text-crust-soft mb-3 text-sm">
                Next week&apos;s Wednesday drop is made for you automatically. Use this for an extra week or a
                skipped one.
              </p>
              <ActionForm action={newDropFromTemplate} className="space-y-3">
                <div>
                  <label htmlFor="template_id" className="font-semibold">
                    Template
                  </label>
                  <select id="template_id" name="template_id" className="admin-field mt-1">
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl_date" className="font-semibold">
                    Pickup date
                  </label>
                  <input
                    id="tpl_date"
                    name="pickup_date"
                    type="date"
                    required
                    min={today}
                    className="admin-field mt-1"
                  />
                </div>
                <Submit className="btn btn-secondary" pending="Making…">
                  Make this drop
                </Submit>
              </ActionForm>
            </Card>
          ) : null}
          <Card>
            <DropCalendar drops={drops} year={p.year} month={p.month} today={today} />
            <div className="mt-4">
              <DropCalendar drops={drops} year={next.year} month={next.month} today={today} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
