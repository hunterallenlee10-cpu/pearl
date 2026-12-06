import { describe, expect, it } from "vitest";
import { pickupIcs } from "./ics";

const order = {
  number: "PB-1042",
  drop: {
    title: "Wednesday pre-order",
    pickupDate: "2026-12-09",
    pickupWindowStart: "07:00",
    pickupWindowEnd: "19:00",
    pickupPlace: "Pearl Bakery Farmstand",
    pickupAddress: "40960 Medley's Neck Rd, Leonardtown, MD 20650",
  },
  items: [{ name: "Organic sourdough sandwich bread", options: ["Cinnamon swirl"], qty: 2 }],
};

describe("pickup calendar file", () => {
  it("uses the pickup window in Eastern time", () => {
    const ics = pickupIcs(order, "https://example.test", new Date("2026-12-06T12:00:00Z"));
    expect(ics).toContain("DTSTART:20261209T120000Z"); // 7 AM EST
    expect(ics).toContain("DTEND:20261210T000000Z"); // 7 PM EST
    expect(ics).toContain("UID:pb-1042@pearlbakery");
    expect(ics).toContain("LOCATION:Pearl Bakery Farmstand\\, 40960");
    expect(ics.endsWith("\r\n")).toBe(true);
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
  });

  it("falls back to an all-day event when the hours aren't set", () => {
    const ics = pickupIcs(
      {
        ...order,
        drop: { ...order.drop, pickupDate: "2026-12-24", pickupWindowStart: null, pickupWindowEnd: null },
      },
      "https://example.test",
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20261224");
    expect(ics).toContain("DTEND;VALUE=DATE:20261225");
  });
});
