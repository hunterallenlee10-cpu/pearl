// Pure rules for drops: status by time, the cancel cut-off, weekly drop dates and payment modes.
// No server or browser APIs, so the shop, the dashboard, cron jobs and tests all share it.

import { addDays, easternDate, easternToUtc, weekdayOf } from "./time";
import type { DropStatus, PaymentMode } from "./shop-types";

type Timed = { status: DropStatus; opensAt: string | Date; closesAt: string | Date };

const t = (d: string | Date) => (typeof d === "string" ? Date.parse(d) : d.getTime());

/**
 * What a drop is right now. Drafts and archived drops never change on their own; everything else
 * follows its times, so the shop is right even between cron runs.
 */
export function effectiveStatus(d: Timed, now: Date): DropStatus {
  if (d.status === "draft" || d.status === "archived") return d.status;
  const n = now.getTime();
  if (n >= t(d.closesAt)) return "closed";
  if (n >= t(d.opensAt)) return d.status === "closed" ? "closed" : "open";
  return d.status === "open" ? "open" : "scheduled";
}

export function isOrderable(d: Timed, now: Date): boolean {
  return effectiveStatus(d, now) === "open" && now.getTime() < t(d.closesAt);
}

/** Free cancellation lasts until cancel_until, which defaults to the order-by time. */
export function cancelDeadline(d: { cancelUntil?: string | Date | null; closesAt: string | Date }): Date {
  return new Date(t(d.cancelUntil ?? d.closesAt));
}

export function canSelfCancel(
  order: { status: string },
  drop: { cancelUntil?: string | Date | null; closesAt: string | Date },
  now: Date,
): boolean {
  if (!["paid", "pay_at_pickup", "pending_payment"].includes(order.status)) return false;
  return now.getTime() < cancelDeadline(drop).getTime();
}

/** Without Stripe keys, card payment isn't possible: online drops take reservations to pay at pickup. */
export function effectivePaymentMode(mode: PaymentMode, stripeReady: boolean): PaymentMode {
  if (stripeReady) return mode;
  return "at_pickup";
}

/** Which ways a checkout can pay when it covers several drops (null = they can't share one checkout). */
export function checkoutPaymentChoices(modes: PaymentMode[]): ("online" | "at_pickup")[] {
  const canOnline = modes.every((m) => m !== "at_pickup");
  const canPickup = modes.every((m) => m !== "online");
  return [...(canOnline ? ["online" as const] : []), ...(canPickup ? ["at_pickup" as const] : [])];
}

export type WeeklyTemplate = {
  pickupWeekday: number;
  closeWeekday: number;
  closeTime: string;
  openWeekday: number;
  openTime: string;
};

/** Order-by and opening times (UTC) for a weekly drop picked up on `pickupDate` (Eastern). */
export function weeklyDropTimes(tpl: WeeklyTemplate, pickupDate: string) {
  const back = (from: number, to: number) => (from - to + 7) % 7 || 7;
  const closeDate = addDays(pickupDate, -back(tpl.pickupWeekday, tpl.closeWeekday));
  const openDate = addDays(closeDate, -back(tpl.closeWeekday, tpl.openWeekday));
  return {
    closeDate,
    openDate,
    closesAt: easternToUtc(closeDate, tpl.closeTime),
    opensAt: easternToUtc(openDate, tpl.openTime),
  };
}

/** The first pickup date on the template's weekday whose order-by time is still ahead of `now`. */
export function nextWeeklyPickup(tpl: WeeklyTemplate, now: Date): string {
  let d = easternDate(now);
  while (weekdayOf(d) !== tpl.pickupWeekday) d = addDays(d, 1);
  while (weeklyDropTimes(tpl, d).closesAt.getTime() <= now.getTime()) d = addDays(d, 7);
  return d;
}

/** The pickup date one week after `pickupDate`. */
export function followingWeek(pickupDate: string): string {
  return addDays(pickupDate, 7);
}

/** Slug for a weekly drop: "wednesday-2026-12-16". */
export function weeklySlug(templateSlug: string, pickupDate: string): string {
  return `${templateSlug}-${pickupDate}`;
}
