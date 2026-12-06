import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getCustomer } from "@/lib/admin-data";
import { formatPhone } from "@/lib/contact";
import { formatDeadlineShort, formatPickupDayShort } from "@/lib/time";
import { formatMoney } from "@/lib/pricing";
import { Badge, Card, PageTitle } from "@/components/admin/bits";
import { NoteForm, OptOutButton } from "@/components/admin/PersonActions";

export const metadata = { title: "Person" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const found = await getCustomer(id);
  if (!found) notFound();
  const { customer: c, consent, orders } = found;
  return (
    <>
      <p className="mb-2">
        <Link href="/admin/people" className="underline underline-offset-2">
          People
        </Link>
      </p>
      <PageTitle
        title={c.name || c.email || formatPhone(c.phone)}
        sub={`Since ${formatDeadlineShort(new Date(c.createdAt))} · from ${c.source.replace(/[-_]/g, " ")}`}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="font-display text-crust text-2xl">Contact</h2>
            {c.email ? (
              <p>
                <a href={`mailto:${c.email}`} className="underline underline-offset-2">
                  {c.email}
                </a>
              </p>
            ) : null}
            {c.phone ? (
              <p>
                <a href={`tel:${c.phone}`} className="underline underline-offset-2">
                  {formatPhone(c.phone)}
                </a>
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <strong>Emails about drops:</strong> {c.emailOptIn ? "yes" : "no"}
              </p>
              {c.emailOptIn ? <OptOutButton id={c.id} channel="email" /> : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <strong>Texts about drops:</strong> {c.smsOptIn ? "yes" : "no"}
              </p>
              {c.smsOptIn ? <OptOutButton id={c.id} channel="sms" /> : null}
            </div>
            {c.smsOptIn && c.smsConsentText ? (
              <p className="text-crust-soft text-sm">
                Agreed to: &ldquo;{c.smsConsentText}&rdquo;
                {c.smsConsentAt ? ` on ${formatDeadlineShort(new Date(c.smsConsentAt))}` : ""}
              </p>
            ) : null}
            <p className="text-crust-soft text-sm">
              Only they can sign up again, from the website or their preferences link.
            </p>
          </Card>
          <Card>
            <NoteForm id={c.id} notes={c.notes} />
          </Card>
          <Card>
            <h2 className="font-display text-crust mb-2 text-2xl">Consent history</h2>
            {consent.length ? (
              <ul className="space-y-2 text-sm">
                {consent.map((e, i) => (
                  <li key={i}>
                    <strong>
                      {e.channel === "sms" ? "Texts" : "Emails"} {e.action === "opt_in" ? "on" : "off"}
                    </strong>{" "}
                    <span className="text-crust-soft">
                      {formatDeadlineShort(new Date(e.created_at))}, {e.source.replace(/[-_]/g, " ")}
                    </span>
                    {e.wording ? <span className="block">&ldquo;{e.wording}&rdquo;</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-crust-soft">Nothing recorded.</p>
            )}
          </Card>
        </div>
        <Card>
          <h2 className="font-display text-crust mb-2 text-2xl">Orders</h2>
          {orders.length ? (
            <ul className="divide-crust/10 divide-y">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="hover:bg-parchment flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-3"
                  >
                    <span className="flex-1">
                      <span className="font-semibold">{o.number}</span>{" "}
                      <span className="text-crust-soft">
                        {o.drop.basketLabel}, {formatPickupDayShort(o.drop.pickupDate)}
                      </span>
                    </span>
                    <span>{formatMoney(o.totalCents)}</span>
                    <Badge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-crust-soft">No orders yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
