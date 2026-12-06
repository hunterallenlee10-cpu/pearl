import Link from "next/link";
import type { AdminDrop } from "@/lib/admin-data";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** A month grid with each drop on its pickup day. */
export function DropCalendar({
  drops,
  year,
  month,
  today,
}: {
  drops: AdminDrop[];
  year: number;
  month: number;
  today: string;
}) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from(
      { length: days },
      (_, i) => `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
  while (cells.length % 7) cells.push(null);
  const byDate = new Map<string, AdminDrop[]>();
  for (const d of drops) byDate.set(d.pickupDate, [...(byDate.get(d.pickupDate) ?? []), d]);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return (
    <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
      <caption className="font-display text-crust mb-1 text-left text-xl">{monthName.format(first)}</caption>
      <thead>
        <tr>
          {WEEK.map((d) => (
            <th key={d} scope="col" className="text-crust-soft font-semibold">
              <abbr title={d} className="no-underline">
                {d.slice(0, 1)}
              </abbr>
              <span className="sr-only">{d.slice(1)}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((w, i) => (
          <tr key={i}>
            {w.map((date, j) => {
              const list = date ? (byDate.get(date) ?? []) : [];
              return (
                <td
                  key={j}
                  className={`h-16 rounded-lg align-top ${date ? "bg-white" : ""} ${date === today ? "ring-crust ring-2" : ""}`}
                >
                  {date ? (
                    <div className="p-1">
                      <span className="text-crust-soft">{Number(date.slice(8))}</span>
                      {list.map((d) => (
                        <Link
                          key={d.id}
                          href={`/admin/drops/${d.id}`}
                          className={`mt-0.5 block rounded px-1 text-[11px] leading-tight font-semibold break-words ${d.status === "open" ? "bg-[#e3eedb]" : d.status === "draft" ? "bg-parchment" : "bg-kraft"}`}
                          title={d.title}
                        >
                          {d.basketLabel}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
