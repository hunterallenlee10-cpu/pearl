import { currentAdmin } from "@/lib/admin";
import { listOrders } from "@/lib/admin-data";
import { toCsv } from "@/lib/csv";
import { ORDER_STATUS_LABEL } from "@/lib/admin-labels";
import { easternDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await currentAdmin())) return new Response("Not signed in", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const drop = sp.get("drop") ?? undefined;
  const orders = await listOrders({
    dropId: drop && /^[0-9a-f-]{36}$/.test(drop) ? drop : undefined,
    show: sp.get("show") ?? "active",
    q: sp.get("q") ?? undefined,
    limit: 5000,
  });
  const money = (c: number) => (c / 100).toFixed(2);
  const csv = toCsv([
    [
      "Order",
      "Status",
      "Drop",
      "Pickup date",
      "Name",
      "Email",
      "Phone",
      "Items",
      "Subtotal",
      "Tip",
      "Total",
      "Refunded",
      "Payment",
      "Paid at",
      "Picked up at",
      "Note",
      "Ordered at",
    ],
    ...orders.map((o) => [
      o.number,
      ORDER_STATUS_LABEL[o.status] ?? o.status,
      o.drop.title,
      o.drop.pickupDate,
      o.customer.name,
      o.customer.email,
      o.customer.phone,
      o.items
        .map((i) => `${i.qty} x ${i.name}${i.options.length ? ` (${i.options.join(", ")})` : ""}`)
        .join("; "),
      money(o.subtotalCents),
      money(o.tipCents),
      money(o.totalCents),
      money(o.refundedCents),
      o.paymentMethod === "online" ? "Card online" : "At pickup",
      o.paidAt,
      o.pickedUpAt,
      o.notes,
      o.createdAt,
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pearl-bakery-orders-${easternDate(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
