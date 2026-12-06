import { describe, expect, it } from "vitest";
import { centsToDollars, dollarsToCents, fromEasternInput, slugify, toEasternInput } from "./admin-form";

describe("dashboard form values", () => {
  it("dollars and cents", () => {
    expect(dollarsToCents("12.50")).toBe(1250);
    expect(dollarsToCents("$12.5")).toBe(1250);
    expect(dollarsToCents("11")).toBe(1100);
    expect(dollarsToCents("")).toBeNull();
    expect(dollarsToCents("abc")).toBeNaN();
    expect(dollarsToCents("-3")).toBeNaN();
    expect(centsToDollars(1100)).toBe("11");
    expect(centsToDollars(1250)).toBe("12.50");
    expect(centsToDollars(null)).toBe("");
  });
  it("datetime-local fields are Eastern time, across DST", () => {
    expect(fromEasternInput("2026-12-07T23:59")?.toISOString()).toBe("2026-12-08T04:59:00.000Z");
    expect(fromEasternInput("2026-07-01T07:00")?.toISOString()).toBe("2026-07-01T11:00:00.000Z");
    expect(toEasternInput("2026-12-08T04:59:00.000Z")).toBe("2026-12-07T23:59");
    expect(fromEasternInput("nope")).toBeNull();
  });
  it("slugs", () => {
    expect(slugify("Christmas Eve 2026")).toBe("christmas-eve-2026");
    expect(slugify("Crème Brûlée & Co.")).toBe("creme-brulee-and-co");
  });
});
