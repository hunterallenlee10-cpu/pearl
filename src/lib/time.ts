// Eastern-time helpers for drops. Everything is stored in UTC and shown in America/New_York.
// Pure functions (no server or browser APIs) so the shop, the dashboard and the tests share them.

export const TZ = "America/New_York";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

export type EasternParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function easternParts(d: Date): EasternParts {
  const p: Record<string, string> = {};
  for (const { type, value } of partsFmt.formatToParts(d)) p[type] = value;
  return {
    year: +p.year,
    month: +p.month,
    day: +p.day,
    hour: +p.hour,
    minute: +p.minute,
    second: +p.second,
    weekday: WEEKDAYS.indexOf(p.weekday),
  };
}

/** "2026-12-09" for the Eastern calendar day of `d`. */
export function easternDate(d: Date): string {
  const p = easternParts(d);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * The UTC instant for a wall-clock time in Eastern time, e.g. ("2027-03-08", "23:59:59").
 * Handles daylight saving: the offset is whatever New York uses on that date.
 */
export function easternToUtc(date: string, time = "00:00:00"): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi, s = 0] = time.split(":").map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  // two passes settle the offset even next to a DST switch
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const p = easternParts(new Date(guess));
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += asUtc - wall;
  }
  return new Date(guess);
}

/** Add whole days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Weekday (0 = Sunday) of a "YYYY-MM-DD" date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...opts });
const dayLong = fmt({ weekday: "long", month: "short", day: "numeric" });
const dayShort = fmt({ weekday: "short", month: "short", day: "numeric" });
const dayFull = fmt({ weekday: "long", month: "long", day: "numeric" });
const timeFmt = fmt({ hour: "numeric", minute: "2-digit" });

/** "7 AM", "11:59 PM" */
export function formatTime(d: Date): string {
  return timeFmt.format(d).replace(":00", "").replace(/ /g, " ");
}

/** "7 AM" from a "07:00" wall-clock time. */
export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

/** Noon Eastern on a calendar date, so formatting never slips a day. */
const dateAtNoon = (date: string) => easternToUtc(date, "12:00:00");

/** "Monday, Dec 7, 11:59 PM" */
export function formatDeadline(d: Date): string {
  return `${dayLong.format(d)}, ${formatTime(d)}`;
}
/** "Mon, Dec 7, 11:59 PM" */
export function formatDeadlineShort(d: Date): string {
  return `${dayShort.format(d)}, ${formatTime(d)}`;
}
/** "Monday, December 7 at 11:59 PM" */
export function formatDeadlineLong(d: Date): string {
  return `${dayFull.format(d)} at ${formatTime(d)}`;
}
/** "Wednesday, Dec 9" */
export function formatPickupDay(date: string): string {
  return dayLong.format(dateAtNoon(date));
}
/** "Wed, Dec 9" */
export function formatPickupDayShort(date: string): string {
  return dayShort.format(dateAtNoon(date));
}
/** "7 AM to 7 PM", or null while the window isn't set. */
export function formatWindow(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  return `${formatClock(start)} to ${formatClock(end)}`;
}
/** "Wednesday, Dec 9, 7 AM to 7 PM" (or just the day while hours are unset) */
export function formatPickup(date: string, start: string | null, end: string | null, short = false): string {
  const day = short ? formatPickupDayShort(date) : formatPickupDay(date);
  const w = formatWindow(start, end);
  return w ? `${day}, ${w}` : day;
}

/**
 * Countdown wording for an order-by deadline, in whole Eastern calendar days:
 * "Closes in 3 hours" (last day), "Closes tomorrow", "Closes in 14 days", "Closed".
 */
export function countdownLabel(closesAt: Date, now: Date): string {
  const ms = closesAt.getTime() - now.getTime();
  if (ms <= 0) return "Closed";
  const hours = ms / 3_600_000;
  const days = Math.round((Date.parse(easternDate(closesAt)) - Date.parse(easternDate(now))) / 86_400_000);
  if (hours < 1) {
    const mins = Math.max(1, Math.ceil(ms / 60_000));
    return mins === 1 ? "Closes in 1 minute" : `Closes in ${mins} minutes`;
  }
  if (hours < 24 || days <= 0) {
    const h = Math.floor(hours);
    return h === 1 ? "Closes in 1 hour" : `Closes in ${h} hours`;
  }
  if (days === 1) return "Closes tomorrow";
  return `Closes in ${days} days`;
}

/** How urgent the chip should look. */
export function countdownTone(closesAt: Date, now: Date): "closed" | "today" | "soon" | "calm" {
  const ms = closesAt.getTime() - now.getTime();
  if (ms <= 0) return "closed";
  if (easternDate(closesAt) === easternDate(now)) return "today";
  if (ms < 3 * 86_400_000) return "soon";
  return "calm";
}
