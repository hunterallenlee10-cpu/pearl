"use server";
import { setPrefs } from "@/lib/preferences";
import { rateLimited } from "@/lib/rate-limit";

export type PrefsState = { ok: boolean; message: string } | null;

export async function savePreferences(_prev: PrefsState, form: FormData): Promise<PrefsState> {
  if (await rateLimited("prefs", 20))
    return { ok: false, message: "Please wait a few minutes and try again." };
  const token = String(form.get("token") ?? "");
  const smsWanted = form.get("sms") === "yes";
  const smsConsent = form.get("sms_consent") === "yes";
  if (smsWanted && !smsConsent && form.get("sms_was") !== "yes")
    return { ok: false, message: "Tick the box to agree to texts, or leave texts off." };
  const r = await setPrefs(
    token,
    { emailOptIn: form.get("email") === "yes", smsOptIn: smsWanted },
    "preferences_page",
  );
  if (!r) return { ok: false, message: "That link has expired. Use the link in your most recent email." };
  return { ok: true, message: "Saved. Thank you." };
}
