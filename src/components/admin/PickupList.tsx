"use client";

import { useActionState, useDeferredValue, useState } from "react";
import Link from "next/link";
import { markPaid, togglePickedUp } from "@/app/admin/actions/orders";
import { Submit } from "./ui";
import { formatMoney } from "@/lib/pricing";

export type PickupRow = {
  id: string;
  number: string;
  name: string;
  status: string;
  unpaid: boolean;
  totalCents: number;
  items: { qty: number; name: string; options: string }[];
  notes: string | null;
};

function Row({ o }: { o: PickupRow }) {
  const [pickState, pick] = useActionState(togglePickedUp, null);
  const [payState, pay] = useActionState(markPaid, null);
  const picked = o.status === "picked_up";
  const err =
    (pickState && !pickState.ok && pickState.message) || (payState && !payState.ok && payState.message);
  return (
    // picked-up rows step back with a tint and a tick, not faded text (keeps contrast readable outdoors)
    <li
      className={`flex flex-wrap items-center gap-3 py-3.5 ${picked ? "bg-parchment -mx-3 rounded-lg px-3" : ""}`}
    >
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-lg font-semibold">
          {picked ? (
            <span aria-hidden className="text-wheat-ink mr-1.5">
              ✓
            </span>
          ) : null}
          {o.name || "No name"}{" "}
          <Link
            href={`/admin/orders/${o.id}`}
            className="text-crust-soft text-sm font-normal underline underline-offset-2"
          >
            {o.number}
          </Link>
        </p>
        <ul className="mt-1 space-y-0.5">
          {o.items.map((i, n) => (
            <li key={n}>
              <strong className="inline-block min-w-6">{i.qty}</strong> {i.name}
              {i.options ? <span className="text-crust-soft"> ({i.options})</span> : null}
            </li>
          ))}
        </ul>
        {o.notes ? <p className="mt-1 text-sm italic">“{o.notes}”</p> : null}
        {o.unpaid ? (
          <p className="text-wheat-ink mt-1 text-sm font-semibold">
            Pays at pickup: {formatMoney(o.totalCents)}
          </p>
        ) : null}
        {err ? (
          <p role="alert" className="mt-1 text-sm text-[#7d2f1f]">
            {err}
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        {o.unpaid ? (
          <form action={pay}>
            <input type="hidden" name="id" value={o.id} />
            <Submit className="btn btn-secondary min-h-12 px-4" pending="…">
              Paid<span className="sr-only"> for {o.name}</span>
            </Submit>
          </form>
        ) : null}
        <form action={pick}>
          <input type="hidden" name="id" value={o.id} />
          <Submit className={`btn min-h-12 px-4 ${picked ? "btn-secondary" : "btn-primary"}`} pending="…">
            {picked ? "Undo" : "Picked up"}
            <span className="sr-only"> for {o.name}</span>
          </Submit>
        </form>
      </div>
    </li>
  );
}

export function PickupList({ rows }: { rows: PickupRow[] }) {
  const [q, setQ] = useState("");
  const term = useDeferredValue(q.trim().toLowerCase());
  const shown = term
    ? rows.filter((r) => r.name.toLowerCase().includes(term) || r.number.toLowerCase().includes(term))
    : rows;
  const waiting = shown.filter((r) => r.status !== "picked_up");
  const done = shown.filter((r) => r.status === "picked_up");
  return (
    <div>
      <label htmlFor="pickup-search" className="sr-only">
        Search by name or order number
      </label>
      <input
        id="pickup-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or order number"
        className="admin-field"
        autoComplete="off"
      />
      <ul className="divide-crust/10 mt-2 divide-y">
        {waiting.map((o) => (
          <Row key={o.id} o={o} />
        ))}
      </ul>
      {done.length ? (
        <>
          <h3 className="eyebrow text-crust-soft mt-6">Picked up ({done.length})</h3>
          <ul className="divide-crust/10 divide-y">
            {done.map((o) => (
              <Row key={o.id} o={o} />
            ))}
          </ul>
        </>
      ) : null}
      {!shown.length ? <p className="text-crust-soft py-6 text-center">No one by that name.</p> : null}
    </div>
  );
}
