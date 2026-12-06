import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { validTwilioSignature } from "./twilio-signature";

describe("Twilio signature", () => {
  const url = "https://example.test/api/twilio/inbound";
  const params = { From: "+14435550100", Body: "STOP", To: "+14435550199" };
  const sign = (token: string) =>
    crypto
      .createHmac("sha1", token)
      .update(
        url +
          Object.keys(params)
            .sort()
            .map((k) => k + params[k as keyof typeof params])
            .join(""),
      )
      .digest("base64");

  it("accepts Twilio's signature and rejects anything else", () => {
    expect(validTwilioSignature("secret", url, params, sign("secret"))).toBe(true);
    expect(validTwilioSignature("secret", url, params, sign("other"))).toBe(false);
    expect(validTwilioSignature("secret", url, { ...params, Body: "START" }, sign("secret"))).toBe(false);
    expect(validTwilioSignature("secret", url, params, null)).toBe(false);
  });
});
