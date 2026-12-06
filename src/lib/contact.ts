// Contact details: normalising phone numbers and the exact consent wording customers see.

/** The text-message consent line, shown next to the unticked box and stored with each opt-in. */
export const SMS_CONSENT_TEXT =
  "Text me when Pearl Bakery opens orders. Up to 4 texts a month. Reply STOP to stop.";
/** Consent for the pickup-reminder text at checkout. */
export const SMS_REMINDER_CONSENT_TEXT =
  "Text me a pickup reminder for this order. Message and data rates may apply. Reply STOP to stop.";
export const EMAIL_CONSENT_TEXT = "Email me when orders open, plus occasional news.";

/** US numbers to E.164 ("+14436248782"); null if it isn't a usable number. */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (input.trim().startsWith("+") && digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

/** "(443) 624-8782" from "+14436248782" */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}
