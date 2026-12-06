import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  announcement,
  orderConfirmation,
  pickupReminder,
  pickupReminderSms,
  quoteReply,
  type EmailOrder,
} from "./templates";

const order: EmailOrder = {
  number: "PB-1042",
  status: "paid",
  paymentMethod: "online",
  tipCents: 200,
  totalCents: 2000,
  drop: {
    title: "Wednesday pre-order",
    basketLabel: "Wednesday",
    pickupDate: "2026-12-09",
    pickupWindowStart: "07:00",
    pickupWindowEnd: "19:00",
    pickupPlace: "Pearl Bakery Farmstand",
    pickupAddress: "40960 Medley's Neck Rd, Leonardtown, MD 20650",
    cancelUntil: "2026-12-08T04:59:59Z",
  },
  items: [
    { name: "Sourdough bread bowl", options: [], unitCents: 600, qty: 1 },
    { name: "Organic sourdough sandwich bread", options: ["Cinnamon swirl"], unitCents: 1200, qty: 1 },
  ],
};

const noDashes = (s: string) => expect(/—|\s--\s/.test(s.replace(/<!--|-->/g, ""))).toBe(false);

describe("emails", () => {
  it("confirmation has the order, pickup, cancel line and both versions", () => {
    const e = orderConfirmation({ name: "Sam Baker", orders: [order], orderUrl: "https://example.test/o" });
    expect(e.subject).toBe("Your Pearl Bakery order PB-1042");
    for (const part of [e.html, e.text]) {
      expect(part).toContain("Sam");
      expect(part).toContain("Wednesday, Dec 9, 7 AM to 7 PM");
      expect(part).toContain("Cinnamon swirl");
      expect(part).toContain("$20.00");
      expect(part).toContain("Monday, December 7 at 11:59 PM");
      expect(part).not.toContain("undefined");
      noDashes(part);
    }
    if (process.env.EMAIL_PREVIEW) writeFileSync(process.env.EMAIL_PREVIEW, e.html);
  });

  it("escapes what customers typed", () => {
    const e = orderConfirmation({
      name: "<script>x</script>",
      orders: [order],
      orderUrl: "https://example.test/o",
    });
    expect(e.html).not.toContain("<script>");
  });

  it("marketing email carries unsubscribe and preferences links", () => {
    const e = announcement({
      subject: "Wednesday orders are open",
      body: "Fresh sourdough this week.\n\nOrder by Monday night.",
      ctaUrl: "https://example.test/order",
      unsubscribeUrl: "https://example.test/api/unsubscribe?token=abc",
      preferencesUrl: "https://example.test/preferences?token=abc",
    });
    expect(e.html).toContain("api/unsubscribe?token=abc");
    expect(e.text).toContain("Preferences: https://example.test/preferences?token=abc");
    noDashes(e.html);
  });

  it("reminders and quotes read cleanly", () => {
    const r = pickupReminder({ name: "Sam", order, when: "tomorrow", orderUrl: "https://example.test/o" });
    expect(r.subject).toBe("Pickup tomorrow: your Pearl Bakery order PB-1042");
    expect(pickupReminderSms(order, "tomorrow")).toMatch(/Reply STOP/);
    const q = quoteReply({
      name: "Sam",
      message: "Happy to!",
      quotedCents: 6000,
      depositCents: 2000,
      depositUrl: "https://pay.example/x",
    });
    expect(q.text).toContain("Pay the deposit: https://pay.example/x");
    noDashes(q.html);
  });
});
