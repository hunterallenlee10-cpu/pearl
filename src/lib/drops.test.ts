import { describe, expect, it } from "vitest";
import {
  canSelfCancel,
  cancelDeadline,
  checkoutPaymentChoices,
  effectivePaymentMode,
  effectiveStatus,
  nextWeeklyPickup,
  weeklyDropTimes,
} from "./drop-logic";
import { countdownLabel, countdownTone, easternToUtc, formatDeadline, formatPickup } from "./time";
import { PricingError, formatMoney, formatMoneyExact, totals, unitPriceCents } from "./pricing";
import { wednesdayTemplate } from "@/content/shop-menu";
import type { ShopItem } from "./shop-types";

const tpl = wednesdayTemplate;

describe("weekly Wednesday drop times (Eastern, across DST)", () => {
  it("Dec 9, 2026: order by Mon Dec 7 11:59 PM EST, opens Tue Dec 1", () => {
    const t = weeklyDropTimes(tpl, "2026-12-09");
    expect(t.closeDate).toBe("2026-12-07");
    expect(t.closesAt.toISOString()).toBe("2026-12-08T04:59:59.000Z"); // -05:00
    expect(t.openDate).toBe("2026-12-01");
    expect(t.opensAt.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });
  it("spring forward (Sun Mar 14, 2027): opens in EST, closes Mon Mar 15 at 11:59 PM EDT", () => {
    const t = weeklyDropTimes(tpl, "2027-03-17");
    expect(t.closesAt.toISOString()).toBe("2027-03-16T03:59:59.000Z"); // -04:00
    expect(t.opensAt.toISOString()).toBe("2027-03-09T05:00:00.000Z"); // Tue Mar 9, -05:00
    expect(weeklyDropTimes(tpl, "2027-03-10").closesAt.toISOString()).toBe("2027-03-09T04:59:59.000Z");
  });
  it("fall back: Mon Nov 1, 2027 closes in EDT, Mon Nov 8 in EST", () => {
    expect(weeklyDropTimes(tpl, "2027-11-03").closesAt.toISOString()).toBe("2027-11-02T03:59:59.000Z");
    expect(weeklyDropTimes(tpl, "2027-11-10").closesAt.toISOString()).toBe("2027-11-09T04:59:59.000Z");
  });
  it("easternToUtc picks the right offset on the switch days", () => {
    expect(easternToUtc("2027-03-14", "12:00:00").toISOString()).toBe("2027-03-14T16:00:00.000Z");
    expect(easternToUtc("2027-11-07", "12:00:00").toISOString()).toBe("2027-11-07T17:00:00.000Z");
  });
  it("next pickup rolls to the following week once Monday's cut-off passes", () => {
    expect(nextWeeklyPickup(tpl, new Date("2026-12-06T12:00:00-05:00"))).toBe("2026-12-09");
    expect(nextWeeklyPickup(tpl, new Date("2026-12-07T23:59:58-05:00"))).toBe("2026-12-09");
    expect(nextWeeklyPickup(tpl, new Date("2026-12-08T00:00:00-05:00"))).toBe("2026-12-16");
    expect(nextWeeklyPickup(tpl, new Date("2026-12-09T09:00:00-05:00"))).toBe("2026-12-16");
  });
});

describe("drop status by time", () => {
  const d = {
    status: "scheduled" as const,
    opensAt: "2026-12-01T05:00:00Z",
    closesAt: "2026-12-08T04:59:59Z",
  };
  it("scheduled before it opens, open between, closed after", () => {
    expect(effectiveStatus(d, new Date("2026-11-30T12:00:00Z"))).toBe("scheduled");
    expect(effectiveStatus(d, new Date("2026-12-06T12:00:00Z"))).toBe("open");
    expect(effectiveStatus(d, new Date("2026-12-08T04:59:59Z"))).toBe("closed");
  });
  it("drafts never open on their own; a drop she closed early stays closed", () => {
    expect(effectiveStatus({ ...d, status: "draft" }, new Date("2026-12-06T12:00:00Z"))).toBe("draft");
    expect(effectiveStatus({ ...d, status: "closed" }, new Date("2026-12-06T12:00:00Z"))).toBe("closed");
  });
});

describe("countdown wording", () => {
  const close = new Date("2026-12-07T23:59:59-05:00");
  it("matches the wording customers know", () => {
    expect(countdownLabel(close, new Date("2026-12-06T10:00:00-05:00"))).toBe("Closes tomorrow");
    expect(countdownLabel(new Date("2026-12-20T23:59:59-05:00"), new Date("2026-12-06T10:00:00-05:00"))).toBe(
      "Closes in 14 days",
    );
    expect(countdownLabel(close, new Date("2026-12-07T21:00:00-05:00"))).toBe("Closes in 2 hours");
    expect(countdownLabel(close, new Date("2026-12-07T20:59:00-05:00"))).toBe("Closes in 3 hours");
    expect(countdownLabel(close, new Date("2026-12-07T23:30:00-05:00"))).toBe("Closes in 30 minutes");
    expect(countdownLabel(close, new Date("2026-12-08T00:00:00-05:00"))).toBe("Closed");
  });
  it("uses hours, not 'tomorrow', when under a day is left across midnight", () => {
    const early = new Date("2026-12-08T00:30:00-05:00");
    expect(countdownLabel(early, new Date("2026-12-07T22:00:00-05:00"))).toBe("Closes in 2 hours");
  });
  it("tone", () => {
    expect(countdownTone(close, new Date("2026-12-07T09:00:00-05:00"))).toBe("today");
    expect(countdownTone(close, new Date("2026-12-06T09:00:00-05:00"))).toBe("soon");
    expect(countdownTone(close, new Date("2026-11-30T09:00:00-05:00"))).toBe("calm");
    expect(countdownTone(close, new Date("2026-12-09T09:00:00-05:00"))).toBe("closed");
  });
  it("formats the ticket rows", () => {
    expect(formatDeadline(close)).toBe("Monday, Dec 7, 11:59 PM");
    expect(formatPickup("2026-12-09", "07:00", "19:00")).toBe("Wednesday, Dec 9, 7 AM to 7 PM");
    expect(formatPickup("2026-12-09", "07:00", "19:00", true)).toBe("Wed, Dec 9, 7 AM to 7 PM");
    expect(formatPickup("2026-12-24", null, null)).toBe("Thursday, Dec 24");
  });
});

describe("prices with options and tips", () => {
  const bread: ShopItem = {
    productId: "p1",
    slug: "organic-sourdough-sandwich-bread",
    name: "Organic sourdough sandwich bread",
    description: "",
    priceCents: 1100,
    allergens: ["wheat", "milk"],
    photos: [],
    photoIsExample: false,
    photoCaption: null,
    options: [
      {
        id: "swirl",
        key: "cinnamon-swirl",
        groupLabel: "Extras",
        label: "Cinnamon swirl",
        helpText: null,
        offLabel: null,
        priceDeltaCents: 100,
        kind: "checkbox",
      },
      {
        id: "a",
        key: "a",
        groupLabel: "Size",
        label: "A",
        helpText: null,
        offLabel: null,
        priceDeltaCents: 0,
        kind: "radio",
      },
      {
        id: "b",
        key: "b",
        groupLabel: "Size",
        label: "B",
        helpText: null,
        offLabel: null,
        priceDeltaCents: 200,
        kind: "radio",
      },
    ],
    maxQty: null,
    remaining: null,
    soldOut: false,
  };
  it("adds option deltas", () => {
    expect(unitPriceCents(bread, [])).toBe(1100);
    expect(unitPriceCents(bread, ["swirl"])).toBe(1200);
    expect(formatMoneyExact(unitPriceCents(bread, ["swirl"]))).toBe("$12.00");
    expect(formatMoney(1100)).toBe("$11");
  });
  it("rejects unknown options and two choices in one radio group", () => {
    expect(() => unitPriceCents(bread, ["nope"])).toThrow(PricingError);
    expect(() => unitPriceCents(bread, ["a", "b"])).toThrow(PricingError);
  });
  it("totals with a tip", () => {
    const t = totals(
      [
        { unitPriceCents: 1200, qty: 2 },
        { unitPriceCents: 1000, qty: 1 },
      ],
      200,
    );
    expect(t).toEqual({ subtotal: 3400, tip: 200, total: 3600 });
    expect(totals([{ unitPriceCents: 600, qty: 1 }], -50).tip).toBe(0);
  });
});

describe("cancel cut-off", () => {
  const drop = { closesAt: "2026-12-08T04:59:59Z", cancelUntil: null };
  it("defaults to the order-by time", () => {
    expect(cancelDeadline(drop).toISOString()).toBe("2026-12-08T04:59:59.000Z");
    expect(canSelfCancel({ status: "paid" }, drop, new Date("2026-12-07T20:00:00-05:00"))).toBe(true);
    expect(canSelfCancel({ status: "paid" }, drop, new Date("2026-12-08T00:00:00-05:00"))).toBe(false);
  });
  it("honours an earlier cancel_until and never re-cancels", () => {
    const early = { ...drop, cancelUntil: "2026-12-06T05:00:00Z" };
    expect(canSelfCancel({ status: "pay_at_pickup" }, early, new Date("2026-12-06T10:00:00Z"))).toBe(false);
    expect(canSelfCancel({ status: "cancelled" }, drop, new Date("2026-12-01T10:00:00Z"))).toBe(false);
    expect(canSelfCancel({ status: "picked_up" }, drop, new Date("2026-12-01T10:00:00Z"))).toBe(false);
  });
});

describe("payment modes", () => {
  it("falls back to pay at pickup until Stripe is connected", () => {
    expect(effectivePaymentMode("online", false)).toBe("at_pickup");
    expect(effectivePaymentMode("both", true)).toBe("both");
  });
  it("one checkout across drops offers only what every drop allows", () => {
    expect(checkoutPaymentChoices(["online", "both"])).toEqual(["online"]);
    expect(checkoutPaymentChoices(["both", "both"])).toEqual(["online", "at_pickup"]);
    expect(checkoutPaymentChoices(["online", "at_pickup"])).toEqual([]);
  });
});
