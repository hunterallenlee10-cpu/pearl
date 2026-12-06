import { twilioConfig } from "@/lib/config";
import { db, dbReady } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/contact";
import { business } from "@/content/business";
import { validTwilioSignature } from "@/lib/twilio-signature";

// Replies to the bakery's texting number. STOP and friends turn texts off (Twilio also blocks
// further texts itself); START turns them back on; HELP gets a short answer. The signature
// Twilio sends is checked on every request.

export const dynamic = "force-dynamic";

const STOP = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "REVOKE", "OPTOUT"];
const START = ["START", "UNSTOP", "YES"];
const HELP = ["HELP", "INFO"];

function twiml(message?: string) {
  const body = message
    ? `<Response><Message>${message.replace(/[<&>]/g, (c) => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;" })[c]!)}</Message></Response>`
    : "<Response></Response>";
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>${body}`, {
    headers: { "Content-Type": "text/xml" },
  });
}

export async function POST(req: Request) {
  const cfg = twilioConfig();
  if (!cfg.ready || !dbReady()) return new Response("Texts are not connected", { status: 503 });
  const form = new URLSearchParams(await req.text());
  const params = Object.fromEntries(form);
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const url = `${proto}://${host}${new URL(req.url).pathname}`;
  if (!validTwilioSignature(cfg.token, url, params, req.headers.get("x-twilio-signature")))
    return new Response("Bad signature", { status: 403 });

  const word = (params.Body ?? "").trim().toUpperCase().split(/\s+/)[0] ?? "";
  const phone = normalizePhone(params.From);
  const { data: c } = phone
    ? await db().from("customers").select("id").eq("phone", phone).maybeSingle()
    : { data: null };

  if (STOP.includes(word)) {
    if (c) {
      await db().from("customers").update({ sms_opt_in: false }).eq("id", c.id);
      // no more reminder texts for orders already placed either
      await db().from("orders").update({ sms_reminder: false }).eq("customer_id", c.id);
      await db()
        .from("consent_events")
        .insert({
          customer_id: c.id,
          channel: "sms",
          action: "opt_out",
          wording: `Replied ${word} by text`,
          source: "sms_reply",
        });
    }
    return twiml(); // Twilio sends the carrier-required STOP confirmation itself
  }
  if (START.includes(word)) {
    if (c) {
      const now = new Date().toISOString();
      await db()
        .from("customers")
        .update({ sms_opt_in: true, sms_consent_text: `Replied ${word} by text`, sms_consent_at: now })
        .eq("id", c.id);
      await db()
        .from("consent_events")
        .insert({
          customer_id: c.id,
          channel: "sms",
          action: "opt_in",
          wording: `Replied ${word} by text`,
          source: "sms_reply",
        });
    }
    return twiml();
  }
  if (HELP.includes(word))
    return twiml(
      `Pearl Bakery: texts about pre-order drops and pickups. Email ${business.email}. Reply STOP to stop.`,
    );
  return twiml(
    `Pearl Bakery here. This number only sends updates. Email ${business.email} and I'll get back to you.`,
  );
}
