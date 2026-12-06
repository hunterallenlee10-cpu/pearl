import crypto from "node:crypto";

/** Twilio signs the full URL plus the POST params sorted by name, with HMAC-SHA1. */
export function validTwilioSignature(
  token: string,
  url: string,
  params: Record<string, string>,
  sig: string | null,
) {
  if (!sig) return false;
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((k) => k + params[k])
      .join("");
  const expected = crypto.createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
