import { describe, expect, it } from "vitest";
import { bakeLineText, bakeTotals } from "./bake";
import { guessMapping, isYes, parseCsv, toCsv } from "./csv";

describe("bake list", () => {
  it("totals per product and per option", () => {
    const t = bakeTotals([
      { name: "Classic Sourdough", options: ["Loaf shape"], qty: 3 },
      { name: "Classic Sourdough", options: ["Boule"], qty: 9 },
      { name: "Classic Sourdough", options: ["Loaf shape"], qty: 2 },
      { name: "Cinnamon Rolls", options: [], qty: 2 },
      { name: "Cinnamon Rolls", options: ["Extra frosting"], qty: 1 },
    ]);
    expect(t.map(bakeLineText)).toEqual([
      "Cinnamon Rolls: 3 (extra frosting: 1, plain: 2)",
      "Classic Sourdough: 14 (boule: 9, loaf shape: 5)",
    ]);
  });
  it("items without options are a plain count", () => {
    expect(bakeLineText(bakeTotals([{ name: "Bagels", options: [], qty: 4 }])[0])).toBe("Bagels: 4");
  });
});

describe("csv", () => {
  it("escapes quotes, commas, newlines and formula starts", () => {
    expect(toCsv([["a,b", 'say "hi"', "=SUM(A1)", "line\nbreak", null, 3]])).toBe(
      '"a,b","say ""hi""",\'=SUM(A1),"line\nbreak",,3\r\n',
    );
  });
  it("parses quoted fields and CRLF, skipping blank lines", () => {
    expect(parseCsv('﻿Name,Email\r\n"Lee, Ann","a@x.com"\r\n\r\nBo,"b""q@x.com"\n')).toEqual([
      ["Name", "Email"],
      ["Lee, Ann", "a@x.com"],
      ["Bo", 'b"q@x.com'],
    ]);
  });
  it("round-trips", () => {
    const rows = [["x", 'y "z"', "1,2"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("guesses common export headers", () => {
    expect(
      guessMapping(["First Name", "Last Name", "Email Address", "Phone", "Accepts Marketing", "Total"]),
    ).toEqual(["first_name", "last_name", "email", "phone", "email_opt_in", "ignore"]);
    expect(isYes("Yes")).toBe(true);
    expect(isYes("no")).toBe(false);
  });
});
