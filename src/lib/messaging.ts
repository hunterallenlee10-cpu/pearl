import "server-only";
import { db } from "./supabase/server";
import { resendConfig, twilioConfig } from "./config";
import type { Email } from "./email/templates";

// Every email and text goes through here and is written to the `messages` outbox, so the
// dashboard can show what went out and nothing is sent twice. Without keys, messages are logged
// as "skipped" and the order itself is safe in the database.

export type SendStatus = "sent" | "skipped" | "failed" | "duplicate";

type Common = {
  kind: string;
  customerId?: string | null;
  orderId?: string | null;
  announcementId?: string | null;
  /** Skip if this kind already went to this address for this order or announcement. */
  dedupe?: boolean;
};

async function alreadySent(channel: "email" | "sms", to: string, c: Common) {
  if (!c.dedupe || (!c.orderId && !c.announcementId)) return false;
  let q = db()
    .from("messages")
    .select("id")
    .eq("channel", channel)
    .eq("kind", c.kind)
    .eq("to_address", to)
    .in("status", ["sent", "skipped"]);
  q = c.orderId ? q.eq("order_id", c.orderId) : q.eq("announcement_id", c.announcementId!);
  const { data } = await q.limit(1);
  return !!data?.length;
}

async function log(
  channel: "email" | "sms",
  to: string,
  c: Common,
  subject: string | null,
  body: string,
  status: Exclude<SendStatus, "duplicate">,
  providerId: string | null,
  error: string | null,
) {
  const { error: e } = await db()
    .from("messages")
    .insert({
      channel,
      kind: c.kind,
      to_address: to,
      subject,
      body_text: body,
      status,
      provider_id: providerId,
      error,
      customer_id: c.customerId ?? null,
      order_id: c.orderId ?? null,
      announcement_id: c.announcementId ?? null,
    });
  if (e) console.error("outbox write failed", e.message);
}

export async function sendEmail(
  to: string,
  email: Email,
  c: Common & {
    attachments?: { filename: string; content: string; contentType?: string }[];
    headers?: Record<string, string>;
    replyTo?: string;
  },
): Promise<SendStatus> {
  if (await alreadySent("email", to, c)) return "duplicate";
  const cfg = resendConfig();
  if (!cfg.ready) {
    await log("email", to, c, email.subject, email.text, "skipped", null, "RESEND_API_KEY not set");
    return "skipped";
  }
  try {
    const { Resend } = await import("resend");
    const { data, error } = await new Resend(cfg.key).emails.send({
      from: cfg.from,
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(c.replyTo ? { replyTo: c.replyTo } : {}),
      ...(c.headers ? { headers: c.headers } : {}),
      ...(c.attachments
        ? {
            attachments: c.attachments.map((a) => ({
              filename: a.filename,
              content: Buffer.from(a.content, "utf8").toString("base64"),
              contentType: a.contentType,
            })),
          }
        : {}),
    });
    if (error) throw new Error(error.message);
    await log("email", to, c, email.subject, email.text, "sent", data?.id ?? null, null);
    return "sent";
  } catch (e) {
    await log("email", to, c, email.subject, email.text, "failed", null, (e as Error).message.slice(0, 500));
    return "failed";
  }
}

/** Texts only to numbers that gave consent; the caller checks which consent applies. */
export async function sendSms(to: string, body: string, c: Common): Promise<SendStatus> {
  if (await alreadySent("sms", to, c)) return "duplicate";
  const cfg = twilioConfig();
  if (!cfg.ready) {
    await log("sms", to, c, null, body, "skipped", null, "Texts are off until a number is connected");
    return "skipped";
  }
  try {
    const base = cfg.apiBase || "https://api.twilio.com";
    const res = await fetch(`${base}/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${cfg.sid}:${cfg.token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: cfg.from, Body: body }),
    });
    const j = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) throw new Error(j.message || `Twilio ${res.status}`);
    await log("sms", to, c, null, body, "sent", j.sid ?? null, null);
    return "sent";
  } catch (e) {
    await log("sms", to, c, null, body, "failed", null, (e as Error).message.slice(0, 500));
    return "failed";
  }
}

/** Where links in emails and texts point: the real domain once set, else this deployment. */
export function publicOrigin(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (site) return site;
  const vercel = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}
