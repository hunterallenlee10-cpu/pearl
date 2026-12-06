"use server";
import { z } from "zod";
import { db, dbReady } from "@/lib/supabase/server";
import { rateLimited } from "@/lib/rate-limit";
import { EMAIL_CONSENT_TEXT, SMS_CONSENT_TEXT, normalizeEmail, normalizePhone } from "@/lib/contact";
import { business } from "@/content/business";

export type SubscribeResult =
  { ok: true; channel: "email" | "sms"; message: string } | { ok: false; message: string; mailto?: string };

const schema = z.object({
  channel: z.enum(["email", "sms"]),
  email: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  consent: z.string().optional(),
  source: z.string().max(40).optional().default("website"),
  company: z.string().max(0).optional().default(""), // honeypot
});

/** "Never miss the next drop.": adds an email or a phone number (with consent) to her own list. */
export async function subscribe(_prev: SubscribeResult | null, form: FormData): Promise<SubscribeResult> {
  const parsed = schema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "company"))
      return { ok: true, channel: "email", message: "You're on the list." };
    return { ok: false, message: "Something in the form didn't look right. Please try again." };
  }
  const d = parsed.data;
  if (await rateLimited("subscribe", 6)) {
    return { ok: false, message: "That's a lot of sign-ups in a row. Please try again in a few minutes." };
  }

  let email: string | null = null;
  let phone: string | null = null;
  if (d.channel === "email") {
    if (!z.string().email().safeParse(d.email).success)
      return { ok: false, message: "That email doesn't look right." };
    email = normalizeEmail(d.email);
  } else {
    phone = normalizePhone(d.phone);
    if (!phone) return { ok: false, message: "Please enter a 10 digit US mobile number." };
    if (d.consent !== "yes") return { ok: false, message: "Tick the box so I know it's okay to text you." };
  }

  if (!dbReady()) {
    const body = email ? `Please add ${email} to your email list.` : `Please text ${phone} when orders open.`;
    return {
      ok: false,
      message: "Your email app will open with the request filled in. Just hit send.",
      mailto: `mailto:${business.email}?subject=${encodeURIComponent("Add me to the list")}&body=${encodeURIComponent(body)}`,
    };
  }

  const sb = db();
  const now = new Date().toISOString();
  const existing = email
    ? await sb.from("customers").select("id").eq("email", email).maybeSingle()
    : await sb.from("customers").select("id").eq("phone", phone!).maybeSingle();
  if (existing.error) return { ok: false, message: "I couldn't save that just now. Please try again." };

  const patch =
    d.channel === "email"
      ? { email_opt_in: true, email_consent_at: now }
      : { sms_opt_in: true, sms_consent_text: SMS_CONSENT_TEXT, sms_consent_at: now };
  let id = existing.data?.id as string | undefined;
  if (id) {
    const r = await sb.from("customers").update(patch).eq("id", id);
    if (r.error) return { ok: false, message: "I couldn't save that just now. Please try again." };
  } else {
    const r = await sb
      .from("customers")
      .insert({ email, phone, source: `signup:${d.source}`, ...patch })
      .select("id")
      .single();
    if (r.error) return { ok: false, message: "I couldn't save that just now. Please try again." };
    id = r.data.id;
  }
  await sb.from("consent_events").insert({
    customer_id: id,
    channel: d.channel,
    action: "opt_in",
    wording: d.channel === "sms" ? SMS_CONSENT_TEXT : EMAIL_CONSENT_TEXT,
    source: `signup:${d.source}`,
  });

  return d.channel === "email"
    ? { ok: true, channel: "email", message: "You're on the list. I'll email you when orders open." }
    : { ok: true, channel: "sms", message: "You're on the list. I'll text you when orders open." };
}
