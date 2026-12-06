import { currentAdmin } from "@/lib/admin";
import { listCustomers } from "@/lib/admin-data";
import { toCsv } from "@/lib/csv";
import { easternDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await currentAdmin())) return new Response("Not signed in", { status: 401 });
  const show = new URL(req.url).searchParams.get("show") ?? "all";
  const people = await listCustomers({ show });
  const csv = toCsv([
    [
      "Name",
      "Email",
      "Phone",
      "Email list",
      "Text list",
      "Text consent wording",
      "Text consent at",
      "Orders",
      "Source",
      "Added",
    ],
    ...people.map((p) => [
      p.name,
      p.email,
      p.phone,
      p.emailOptIn ? "yes" : "no",
      p.smsOptIn ? "yes" : "no",
      p.smsOptIn ? p.smsConsentText : "",
      p.smsOptIn ? p.smsConsentAt : "",
      p.orderCount,
      p.source,
      p.createdAt,
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pearl-bakery-people-${easternDate(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
