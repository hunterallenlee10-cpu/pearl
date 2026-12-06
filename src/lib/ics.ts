// A calendar file for a pickup: timed if the pickup window is known, all day if not.
import { addDays, easternToUtc } from "./time";

type IcsOrder = {
  number: string;
  drop: {
    title: string;
    pickupDate: string;
    pickupWindowStart: string | null;
    pickupWindowEnd: string | null;
    pickupPlace: string;
    pickupAddress: string;
  };
  items: { name: string; options: string[]; qty: number }[];
};

const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 octets are folded, as the format requires. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest, "utf8") > 75) {
    let cut = 75;
    while (Buffer.byteLength(rest.slice(0, cut), "utf8") > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function pickupIcs(order: IcsOrder, siteUrl: string, now = new Date()): string {
  const d = order.drop;
  const items = order.items
    .map((i) => `${i.qty} × ${i.name}${i.options.length ? ` (${i.options.join(", ")})` : ""}`)
    .join("\n");
  const when =
    d.pickupWindowStart && d.pickupWindowEnd
      ? [
          `DTSTART:${stamp(easternToUtc(d.pickupDate, `${d.pickupWindowStart}:00`))}`,
          `DTEND:${stamp(easternToUtc(d.pickupDate, `${d.pickupWindowEnd}:00`))}`,
        ]
      : [
          `DTSTART;VALUE=DATE:${d.pickupDate.replace(/-/g, "")}`,
          `DTEND;VALUE=DATE:${addDays(d.pickupDate, 1).replace(/-/g, "")}`,
        ];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pearl Bakery//Order Window//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${order.number.toLowerCase()}@pearlbakery`,
    `DTSTAMP:${stamp(now)}`,
    ...when,
    `SUMMARY:${esc(`Pick up your Pearl Bakery order ${order.number}`)}`,
    `LOCATION:${esc(`${d.pickupPlace}, ${d.pickupAddress}`)}`,
    `DESCRIPTION:${esc(`${d.title}\n\n${items}\n\nOrder ${order.number}. ${siteUrl}/pre-order`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
