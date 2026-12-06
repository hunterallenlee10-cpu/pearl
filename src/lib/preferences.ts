import "server-only";
import { db } from "./supabase/server";
import { EMAIL_CONSENT_TEXT, SMS_CONSENT_TEXT } from "./contact";

const TOKEN_RE = /^[a-f0-9]{64}$/;

export type Prefs = {
  id: string;
  email: string | null;
  phone: string | null;
  emailOptIn: boolean;
  smsOptIn: boolean;
};

export async function prefsByToken(token: string | null | undefined): Promise<Prefs | null> {
  if (!token || !TOKEN_RE.test(token)) return null;
  const { data } = await db()
    .from("customers")
    .select("id, email, phone, email_opt_in, sms_opt_in")
    .eq("prefs_token", token)
    .maybeSingle();
  return data
    ? {
        id: data.id,
        email: data.email,
        phone: data.phone,
        emailOptIn: data.email_opt_in,
        smsOptIn: data.sms_opt_in,
      }
    : null;
}

export async function setPrefs(
  token: string,
  next: { emailOptIn?: boolean; smsOptIn?: boolean },
  source: string,
): Promise<Prefs | null> {
  const p = await prefsByToken(token);
  if (!p) return null;
  const now = new Date().toISOString();
  const update: Record<string, unknown> = {};
  const events: {
    customer_id: string;
    channel: string;
    action: string;
    wording: string | null;
    source: string;
  }[] = [];
  if (next.emailOptIn !== undefined && next.emailOptIn !== p.emailOptIn) {
    update.email_opt_in = next.emailOptIn;
    if (next.emailOptIn) update.email_consent_at = now;
    events.push({
      customer_id: p.id,
      channel: "email",
      action: next.emailOptIn ? "opt_in" : "opt_out",
      wording: next.emailOptIn ? EMAIL_CONSENT_TEXT : null,
      source,
    });
  }
  if (next.smsOptIn !== undefined && next.smsOptIn !== p.smsOptIn && p.phone) {
    update.sms_opt_in = next.smsOptIn;
    if (next.smsOptIn) Object.assign(update, { sms_consent_text: SMS_CONSENT_TEXT, sms_consent_at: now });
    events.push({
      customer_id: p.id,
      channel: "sms",
      action: next.smsOptIn ? "opt_in" : "opt_out",
      wording: next.smsOptIn ? SMS_CONSENT_TEXT : null,
      source,
    });
  }
  if (events.length) {
    await db().from("customers").update(update).eq("id", p.id);
    await db().from("consent_events").insert(events);
  }
  return prefsByToken(token);
}
