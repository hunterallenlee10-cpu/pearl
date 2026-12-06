import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { listCustomers, subscriberCounts } from "@/lib/admin-data";
import { formatPhone } from "@/lib/contact";
import { Card, Empty, FilterLinks, PageTitle } from "@/components/admin/bits";

export const metadata = { title: "People" };

const SHOW = [
  { value: "all", label: "Everyone" },
  { value: "customers", label: "Customers" },
  { value: "email", label: "Email list" },
  { value: "sms", label: "Text list" },
];

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; q?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const show = SHOW.some((s) => s.value === sp.show) ? sp.show! : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const [people, counts] = await Promise.all([listCustomers({ show, q }), subscriberCounts()]);
  const shown = people.slice(0, 300);
  return (
    <>
      <PageTitle
        title="People"
        sub={`${counts.email} on the email list, ${counts.sms} on the text list.`}
        action={
          <div className="flex gap-2">
            <Link href="/admin/people/import" className="btn btn-secondary">
              Import CSV
            </Link>
            <a href={`/admin/people/export?show=${show}`} className="btn btn-secondary" download>
              Export CSV
            </a>
          </div>
        }
      />
      <form action="/admin/people" className="mb-4 flex gap-2">
        <input type="hidden" name="show" value={show} />
        <label htmlFor="pq" className="sr-only">
          Search people
        </label>
        <input
          id="pq"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Name, email or phone"
          className="admin-field"
        />
        <button className="btn btn-primary">Search</button>
      </form>
      <FilterLinks
        label="Who"
        options={SHOW}
        current={show}
        hrefFor={(v) => `/admin/people?show=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
      />
      {shown.length ? (
        <Card className="p-0 sm:p-0">
          <ul className="divide-crust/10 divide-y">
            {shown.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/people/${p.id}`}
                  className="hover:bg-parchment flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="block font-semibold">{p.name || p.email || formatPhone(p.phone)}</span>
                    <span className="text-crust-soft block truncate text-sm">
                      {[p.email, formatPhone(p.phone)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="text-crust-soft text-sm">
                    {p.orderCount} order{p.orderCount === 1 ? "" : "s"}
                  </span>
                  <span className="flex gap-1.5 text-sm">
                    {p.emailOptIn ? <span className="bg-kraft rounded-full px-2">Email</span> : null}
                    {p.smsOptIn ? <span className="bg-kraft rounded-full px-2">Texts</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Empty>Nobody here yet.</Empty>
      )}
      {people.length > shown.length ? (
        <p className="text-crust-soft mt-3">
          Showing the newest 300 of {people.length}. Search to find someone, or export everyone.
        </p>
      ) : null}
    </>
  );
}
