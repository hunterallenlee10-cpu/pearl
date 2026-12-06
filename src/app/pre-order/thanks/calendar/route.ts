import { getCheckout } from "@/lib/orders";
import { pickupIcs } from "@/lib/ics";
import { dbReady } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!dbReady()) return new Response("Not found", { status: 404 });
  const view = await getCheckout(url.searchParams.get("ref"));
  const order = view?.orders.find((o) => o.id === url.searchParams.get("order"));
  if (!order) return new Response("Not found", { status: 404 });
  const body = pickupIcs(order, url.origin);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="pearl-bakery-${order.number.toLowerCase()}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
