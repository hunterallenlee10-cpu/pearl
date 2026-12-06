import { requireAdmin } from "@/lib/admin";
import { listQuotes } from "@/lib/admin-data";
import { stripeConfig } from "@/lib/config";
import { formatDeadlineShort } from "@/lib/time";
import { formatMoneyExact } from "@/lib/pricing";
import { formatPhone } from "@/lib/contact";
import { QUOTE_STATUS_LABEL } from "@/lib/admin-labels";
import { Card, Empty, FilterLinks, PageTitle } from "@/components/admin/bits";
import { QuoteReply, QuoteStatusButtons } from "@/components/admin/QuoteReply";

export const metadata = { title: "Quotes" };

const KIND: Record<string, string> = {
  cake: "Cinnamon roll cake",
  custom: "Custom request",
  preorder: "Order request",
};

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const { show = "open" } = await searchParams;
  const quotes = await listQuotes(show === "all" ? "all" : "open");
  const stripeReady = stripeConfig().ready;
  return (
    <>
      <PageTitle
        title="Quotes"
        sub="Cake builder and custom requests. Reply with a price and an optional deposit."
      />
      <FilterLinks
        label="Which requests"
        options={[
          { value: "open", label: "Open" },
          { value: "all", label: "All" },
        ]}
        current={show === "all" ? "all" : "open"}
        hrefFor={(v) => `/admin/quotes?show=${v}`}
      />
      {quotes.length ? (
        <ul className="space-y-6">
          {quotes.map((q) => (
            <li key={q.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="eyebrow text-wheat-ink">{KIND[q.kind] ?? q.kind}</p>
                    <h2 className="font-display text-crust text-2xl">{q.name}</h2>
                    <p className="text-crust-soft text-sm">
                      <a href={`mailto:${q.email}`} className="underline underline-offset-2">
                        {q.email}
                      </a>
                      {q.phone ? ` · ${formatPhone(q.phone)}` : ""} ·{" "}
                      {formatDeadlineShort(new Date(q.created_at))}
                    </p>
                  </div>
                  <span className="bg-kraft rounded-full px-2.5 py-0.5 text-sm font-semibold">
                    {QUOTE_STATUS_LABEL[q.status] ?? q.status}
                  </span>
                </div>
                <div className="bg-parchment mt-3 rounded-xl p-3 whitespace-pre-line">
                  {q.details || "(no details)"}
                </div>
                {q.notes ? <p className="mt-2 whitespace-pre-line">“{q.notes}”</p> : null}
                {q.replied_at ? (
                  <div className="mt-3 text-sm">
                    <p className="font-semibold">
                      You replied {formatDeadlineShort(new Date(q.replied_at))}
                      {q.quoted_cents ? ` · price ${formatMoneyExact(q.quoted_cents)}` : ""}
                      {q.deposit_cents ? ` · deposit ${formatMoneyExact(q.deposit_cents)}` : ""}
                    </p>
                    {q.stripe_payment_link ? (
                      <p>
                        Deposit link:{" "}
                        <a
                          href={q.stripe_payment_link}
                          className="break-all underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {q.stripe_payment_link}
                        </a>
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {q.status === "new" || q.status === "quoted" ? (
                  <details className="mt-4" open={q.status === "new"}>
                    <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                      {q.status === "new" ? "Reply" : "Reply again"}
                    </summary>
                    <QuoteReply
                      id={q.id}
                      first={q.name.split(" ")[0]}
                      stripeReady={stripeReady}
                      replied={!!q.replied_at}
                    />
                  </details>
                ) : null}
                <div className="mt-4">
                  <QuoteStatusButtons id={q.id} status={q.status} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No requests waiting. Cake builder and custom requests from the shop land here.</Empty>
      )}
    </>
  );
}
