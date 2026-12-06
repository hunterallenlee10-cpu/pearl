import { revalidateTag } from "next/cache";
import { dbReady } from "@/lib/supabase/server";
import { ensureWeeklyDrops, isEasternHour, tick } from "@/lib/jobs";
import { sendPickupReminders } from "@/lib/notifications";
import { SHOP_TAG } from "@/lib/drops";

// Vercel Cron calls these with "Authorization: Bearer $CRON_SECRET" (see vercel.json).
//   tick               daily: tidy stored drop statuses and release abandoned checkouts. Both are
//                      already worked out from the clock when anyone reads them, so this is
//                      housekeeping; every job runs once a day so the Vercel Hobby plan accepts it
//   weekly             daily: make sure next week's Wednesday drop exists (as scheduled)
//   reminders-evening  5:55 PM Eastern: "pickup tomorrow"
//   reminders-morning  6:30 AM Eastern: "pickup today" (only if she turned it on)

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!dbReady()) return Response.json({ ok: true, skipped: "database not configured" });
  const { job } = await params;
  const url = new URL(req.url);
  // a fixed clock for tests only
  const at = process.env.ALLOW_TEST_CLOCK === "yes" && url.searchParams.get("at");
  const now = at ? new Date(at) : new Date();
  const force = url.searchParams.get("force") === "1";
  try {
    switch (job) {
      case "tick": {
        const r = await tick();
        revalidateTag(SHOP_TAG, "max");
        return Response.json({ ok: true, ...r });
      }
      case "weekly": {
        const r = await ensureWeeklyDrops(now);
        if (r.created.length) revalidateTag(SHOP_TAG, "max");
        return Response.json({ ok: true, ...r });
      }
      case "reminders-evening":
        if (!force && !isEasternHour(17, now))
          return Response.json({ ok: true, skipped: "not 5 PM Eastern" });
        return Response.json({ ok: true, ...(await sendPickupReminders("evening", now)) });
      case "reminders-morning":
        if (!force && !isEasternHour(6, now)) return Response.json({ ok: true, skipped: "not 6 AM Eastern" });
        return Response.json({ ok: true, ...(await sendPickupReminders("morning", now)) });
      default:
        return new Response("Not found", { status: 404 });
    }
  } catch (e) {
    console.error(`cron ${job} failed`, (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
