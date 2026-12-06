import { setPrefs } from "@/lib/preferences";
import { dbReady } from "@/lib/supabase/server";

// One-click unsubscribe (RFC 8058): mail apps POST here straight from the inbox. A click on the
// link in the email (GET) unsubscribes too, then shows the preferences page.

export const dynamic = "force-dynamic";

async function unsubscribe(url: URL) {
  const token = url.searchParams.get("token") ?? "";
  const channel = url.searchParams.get("channel") === "sms" ? "sms" : "email";
  if (!dbReady()) return null;
  return setPrefs(token, channel === "sms" ? { smsOptIn: false } : { emailOptIn: false }, "unsubscribe_link");
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  await unsubscribe(url);
  return new Response("Unsubscribed", { status: 200, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const done = await unsubscribe(url);
  const token = url.searchParams.get("token") ?? "";
  const dest = done ? `/preferences?token=${token}&unsubscribed=1` : "/preferences";
  return Response.redirect(new URL(dest, url.origin), 303);
}
