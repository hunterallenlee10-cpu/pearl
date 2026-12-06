import type { ReactNode } from "react";
import Link from "next/link";
import { ORDER_STATUS_LABEL, DROP_STATUS_LABEL } from "@/lib/admin-labels";

// Server-friendly display pieces for the dashboard.

export function PageTitle({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-crust text-3xl sm:text-4xl">{title}</h1>
        {sub ? <p className="text-crust-soft mt-1">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

const TONE: Record<string, string> = {
  paid: "bg-[#e3eedb] text-[#2d4a1f]",
  pay_at_pickup: "bg-kraft text-espresso",
  picked_up: "bg-[#dfe7f0] text-[#2b3f57]",
  pending_payment: "bg-parchment text-crust-soft",
  cancelled: "bg-[#f6e3dc] text-[#7d2f1f]",
  refunded: "bg-[#f6e3dc] text-[#7d2f1f]",
  open: "bg-[#e3eedb] text-[#2d4a1f]",
  scheduled: "bg-kraft text-espresso",
  draft: "bg-parchment text-crust-soft",
  closed: "bg-[#dfe7f0] text-[#2b3f57]",
  archived: "bg-parchment text-crust-soft",
};

export function Badge({ status, kind = "order" }: { status: string; kind?: "order" | "drop" }) {
  const label = (kind === "order" ? ORDER_STATUS_LABEL : DROP_STATUS_LABEL)[status] ?? status;
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${TONE[status] ?? ""}`}
    >
      {label}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`admin-card p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="bg-flour text-crust-soft rounded-xl p-5 text-center">{children}</p>;
}

export function FilterLinks({
  options,
  current,
  hrefFor,
  label,
}: {
  options: { value: string; label: string }[];
  current: string;
  hrefFor: (v: string) => string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <Link
          key={o.value}
          href={hrefFor(o.value)}
          aria-current={o.value === current ? "true" : undefined}
          className="ring-crust/25 aria-[current=true]:bg-crust aria-[current=true]:text-flour flex min-h-11 shrink-0 items-center rounded-full bg-white px-4 font-semibold ring-1"
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
