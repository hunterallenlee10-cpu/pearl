import type { ReactNode } from "react";
import { CountdownChip } from "./CountdownChip";
import { formatDeadline, formatPickupDay, formatWindow, TZ } from "@/lib/time";

type TicketDrop = {
  title: string;
  kind: "weekly" | "one_off";
  closesAt: string;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  pickupPlace: string;
  pickupAddress: string;
};

const stubMonth = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short" });
const stubWeekday = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" });
const noon = (d: string) => new Date(`${d}T17:00:00Z`);

/**
 * The pickup ticket that opens every drop: kraft card with perforated edges and a tear-off stub.
 * Text is server-rendered; only the countdown chip updates in the browser.
 */
export function PickupTicket({
  drop,
  at,
  headingLevel = 2,
  headingId,
  stamp,
  footer,
  showCountdown = true,
}: {
  drop: TicketDrop;
  at: string;
  headingLevel?: 2 | 3;
  headingId?: string;
  /** e.g. the "Confirmed" stamp on the thank-you page */
  stamp?: ReactNode;
  footer?: ReactNode;
  showCountdown?: boolean;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const hours = formatWindow(drop.pickupWindowStart, drop.pickupWindowEnd);
  const day = noon(drop.pickupDate);
  return (
    <div className="kraft ticket text-crust shadow-soft relative flex flex-col sm:flex-row">
      <div className="min-w-0 flex-1 px-6 pt-8 pb-7 sm:px-9 sm:pt-9 sm:pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow text-wheat-ink">{drop.kind === "weekly" ? "Every week" : "One day only"}</p>
          {showCountdown && <CountdownChip closesAt={drop.closesAt} at={at} />}
        </div>
        <H id={headingId} className="display-md mt-4 max-w-[18ch]">
          {drop.title}
        </H>
        <dl className="mt-6 grid gap-2.5 text-base sm:text-lg">
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">Order by ·</dt>
            <dd>{formatDeadline(new Date(drop.closesAt))}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">Pick up ·</dt>
            <dd>
              {formatPickupDay(drop.pickupDate)}
              {hours ? `, ${hours}` : <span className="text-crust-soft"> (pickup hours coming soon)</span>}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">Where ·</dt>
            <dd>
              {drop.pickupPlace}, {drop.pickupAddress}
            </dd>
          </div>
        </dl>
        {footer}
      </div>
      <div aria-hidden className="ticket-tear h-[2px] w-full shrink-0 sm:h-auto sm:w-[2px]" />
      <div className="relative flex shrink-0 items-center justify-center gap-6 px-6 py-6 sm:w-(--stub) sm:flex-col sm:gap-5 sm:py-9">
        <div className="text-center leading-none">
          <p className="eyebrow text-wheat-ink">Pick up</p>
          <p className="font-display mt-2 text-xl uppercase">{stubWeekday.format(day)}</p>
          <p className="font-display text-6xl">{Number(drop.pickupDate.slice(8, 10))}</p>
          <p className="font-display text-xl uppercase">{stubMonth.format(day)}</p>
        </div>
        {stamp}
      </div>
    </div>
  );
}
