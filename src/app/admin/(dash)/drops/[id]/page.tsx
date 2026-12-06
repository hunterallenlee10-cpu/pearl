import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getDrop, listProducts, subscriberCounts } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { stripeConfig, twilioConfig } from "@/lib/config";
import { formatDeadline, formatPickup } from "@/lib/time";
import { Badge, Card, PageTitle } from "@/components/admin/bits";
import { DropForm } from "@/components/admin/DropForm";
import { DropStatusButtons } from "@/components/admin/DropStatusButtons";
import { MessageForm } from "@/components/admin/MessageForm";
import { Submit } from "@/components/admin/ui";
import { announceDrop, duplicateDrop, skipAnnouncement } from "@/app/admin/actions/drops";

export const metadata = { title: "Drop" };

export default async function DropPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; exists?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { created, exists } = await searchParams;
  const now = new Date();
  const found = await getDrop(id, now);
  if (!found) notFound();
  const { drop: d, items, stock, announcements } = found;
  const [products, settings, subs] = await Promise.all([listProducts(), getSettings(), subscriberCounts()]);
  const future = new Date(d.closesAt) > now;
  const moves =
    d.status === "draft"
      ? ["open", "schedule", "archive"]
      : d.status === "scheduled"
        ? ["open", "draft"]
        : d.status === "open"
          ? ["close"]
          : d.status === "closed"
            ? [...(future ? ["open"] : []), "archive"]
            : ["unarchive"];
  const pickup = formatPickup(d.pickupDate, d.pickupWindowStart, d.pickupWindowEnd);
  const askToTell = d.status === "open" && !d.announcedAt;

  return (
    <>
      <p className="mb-2">
        <Link href="/admin/drops" className="underline underline-offset-2">
          Drops
        </Link>
      </p>
      <PageTitle
        title={d.title}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge status={d.status} kind="drop" /> Pickup {pickup} · order by{" "}
            {formatDeadline(new Date(d.closesAt))}
          </span>
        }
      />
      {created ? (
        <p role="status" className="mb-4 rounded-xl bg-[#e3eedb] p-3 text-[#2d4a1f]">
          {created === "copy"
            ? "Copied as a draft, a week later. Check the dates and items."
            : "Made as a draft. Check it over, then open or schedule it."}
        </p>
      ) : exists ? (
        <p role="status" className="bg-kraft mb-4 rounded-xl p-3">
          There&apos;s already a drop for that date. Here it is.
        </p>
      ) : null}

      {askToTell ? (
        <Card className="ring-wheat mb-6 ring-2">
          <h2 id="tell" className="font-display text-crust scroll-mt-20 text-2xl">
            Tell your {subs.total} subscriber{subs.total === 1 ? "" : "s"}?
          </h2>
          <p className="text-crust-soft mb-3">
            {subs.email} by email{twilioConfig().ready ? ` and ${subs.sms} by text` : ""}. Edit the message if
            you like.
          </p>
          <MessageForm
            action={announceDrop}
            hidden={{ drop_id: d.id }}
            subject={`Orders are open: ${d.title}`}
            body={`Orders are open for ${d.title}. Order by ${formatDeadline(new Date(d.closesAt))} for pickup ${pickup} at ${d.pickupPlace}.`}
            smsReady={twilioConfig().ready}
            submitLabel="Send it"
          />
          <form action={skipAnnouncement} className="mt-2">
            <input type="hidden" name="drop_id" value={d.id} />
            <Submit className="text-crust-soft min-h-11 underline underline-offset-2" pending="…">
              Not this time
            </Submit>
          </form>
        </Card>
      ) : null}

      {announcements.length ? (
        <ul className="bg-flour mb-6 space-y-1 rounded-xl p-4">
          {announcements.map((a, i) => (
            <li key={i}>
              {a.kind === "orders_open" ? "You told your subscribers" : "You messaged everyone picking up"}{" "}
              {formatDeadline(new Date(a.sent_at))}: &ldquo;{a.subject}&rdquo;, to {a.recipients_count}{" "}
              {a.recipients_count === 1 ? "address" : "addresses"}.
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mb-8 flex flex-wrap items-start gap-x-6 gap-y-4">
        <DropStatusButtons id={d.id} moves={moves} />
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/drops/${d.id}/preview`} className="btn btn-secondary">
            Preview as customer
          </Link>
          <Link href={`/admin/orders?drop=${d.id}`} className="btn btn-secondary">
            Orders ({d.orderCount})
          </Link>
          <Link href={`/admin/bake?date=${d.pickupDate}`} className="btn btn-secondary">
            Bake list
          </Link>
          <form action={duplicateDrop}>
            <input type="hidden" name="id" value={d.id} />
            <Submit className="btn btn-secondary" pending="Copying…">
              Duplicate
            </Submit>
          </form>
        </div>
      </div>

      <DropForm
        drop={d}
        items={items}
        products={products}
        stock={stock}
        defaults={{
          place: settings.pickup.place,
          address: settings.pickup.address,
          tips: settings.tips.defaultEnabled,
        }}
        stripeReady={stripeConfig().ready}
      />
    </>
  );
}
