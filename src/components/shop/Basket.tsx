"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  basket,
  basketDrawer,
  groupsOf,
  itemCount,
  useBasket,
  useBasketDrawer,
  type BasketState,
} from "@/lib/basket-store";
import { checkoutPaymentChoices } from "@/lib/drop-logic";
import { TIP_PRESETS_CENTS, formatMoney, formatMoneyExact, totals } from "@/lib/pricing";
import { formatDeadlineShort, formatPickup } from "@/lib/time";
import { Stepper } from "./Stepper";
import { useFocusTrap, useMounted } from "./ProductSheet";
import { createPortal } from "react-dom";

function BasketIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4 9h16l-1.6 9.2a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8L4 9z" strokeLinejoin="round" />
      <path d="M8.5 9 11 4M15.5 9 13 4M9 13v3M12 13v3M15 13v3" strokeLinecap="round" />
    </svg>
  );
}

/** Basket button in the desktop nav. */
export function NavBasketButton({ tone }: { tone: "solid" | "glass" }) {
  const s = useBasket();
  const n = itemCount(s);
  return (
    <button
      type="button"
      onClick={() => basketDrawer.open()}
      className={`relative inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium ${tone === "solid" ? "ring-crust/25 ring-1" : "ring-1 ring-current/40"}`}
    >
      <BasketIcon />
      <span>Basket</span>
      <span className="sr-only">, {n === 1 ? "1 item" : `${n} items`}</span>
      {n > 0 && (
        <span
          aria-hidden
          className="bg-crust text-flour grid min-w-6 place-items-center rounded-full px-1.5 text-sm font-semibold"
        >
          {n}
        </span>
      )}
    </button>
  );
}

const PROGRESS = ["Basket", "Your details", "Payment"] as const;
export function CheckoutProgress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol
      className="flex items-center gap-x-2 text-[0.8125rem] sm:gap-x-3 sm:text-sm"
      aria-label="Checkout steps"
    >
      {PROGRESS.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li
            key={label}
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
            aria-current={state === "current" ? "step" : undefined}
          >
            <span
              aria-hidden
              className={`grid size-6 place-items-center rounded-full text-xs font-semibold sm:size-7 ${
                state === "current"
                  ? "bg-crust text-flour"
                  : state === "done"
                    ? "bg-wheat text-espresso"
                    : "ring-crust/30 ring-1"
              }`}
            >
              {state === "done" ? "✓" : n}
            </span>
            <span className={state === "current" ? "font-semibold" : "text-crust-soft"}>
              {label}
              {state === "done" && <span className="sr-only"> (done)</span>}
            </span>
            {i < PROGRESS.length - 1 && <span aria-hidden className="bg-crust/25 h-px w-3 sm:w-5" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Tip picker: No tip, $1, $2, $5, Other. */
export function TipPicker({
  value,
  onChange,
  presets = TIP_PRESETS_CENTS,
}: {
  value: number | null;
  onChange: (c: number) => void;
  presets?: readonly number[];
}) {
  const isPreset = value === 0 || (value !== null && presets.includes(value));
  const [other, setOther] = useState(!isPreset && value !== null);
  const opt =
    "has-[:checked]:bg-crust has-[:checked]:text-flour has-[:focus-visible]:outline-wheat ring-crust/25 inline-flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-full px-4 font-semibold ring-1 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2";
  return (
    <fieldset>
      <legend className="font-semibold">Add a tip for the baker?</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className={opt}>
          <input
            type="radio"
            name="tip"
            className="sr-only"
            checked={value === 0 && !other}
            onChange={() => (setOther(false), onChange(0))}
          />
          No tip
        </label>
        {presets.map((c) => (
          <label key={c} className={opt}>
            <input
              type="radio"
              name="tip"
              className="sr-only"
              checked={value === c && !other}
              onChange={() => (setOther(false), onChange(c))}
            />
            {formatMoney(c)}
          </label>
        ))}
        <label className={opt}>
          <input
            type="radio"
            name="tip"
            className="sr-only"
            checked={other}
            onChange={() => setOther(true)}
          />
          Other
        </label>
      </div>
      {other && (
        <label className="mt-3 flex items-center gap-2">
          <span>Tip amount $</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.5"
            defaultValue={value ? value / 100 : ""}
            onChange={(e) => onChange(Math.round((Number(e.target.value) || 0) * 100))}
            className="bg-flour w-24 rounded-xl px-3 py-2 shadow-[inset_0_0_0_1.5px_rgb(91_58_36/0.25)]"
          />
        </label>
      )}
    </fieldset>
  );
}

export function basketSummary(s: BasketState) {
  const groups = groupsOf(s);
  const choices = checkoutPaymentChoices(groups.map((g) => g.drop.effectivePaymentMode));
  const tipsAllowed = choices.includes("online") && groups.some((g) => g.drop.tipsEnabled);
  const t = totals(
    s.lines.map((l) => ({ unitPriceCents: l.unitCents, qty: l.qty })),
    tipsAllowed ? (s.tipCents ?? 0) : 0,
  );
  return { groups, choices, tipsAllowed, ...t };
}

/** One group per pickup: "Your Wednesday basket", lines, pickup card, free-cancellation line. */
export function BasketGroups({
  s,
  editable = true,
  headingLevel = 3,
}: {
  s: BasketState;
  editable?: boolean;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="space-y-6">
      {groupsOf(s).map(({ drop, lines }) => (
        <section
          key={drop.id}
          aria-labelledby={`bk-${drop.id}`}
          className="bg-flour ring-crust/10 rounded-[var(--radius-card)] p-4 ring-1 sm:p-5"
        >
          <H id={`bk-${drop.id}`} className="font-display text-2xl">
            Your {drop.basketLabel} basket
          </H>
          <ul className="divide-crust/10 mt-3 divide-y">
            {lines.map((l) => (
              <li key={l.key} className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{l.name}</p>
                  {l.optionLabels.length > 0 && (
                    <p className="text-crust-soft text-sm">{l.optionLabels.join(", ")}</p>
                  )}
                  <p className="text-crust-soft text-sm">
                    {formatMoney(l.unitCents)} each{!editable && ` · ${l.qty}`}
                  </p>
                </div>
                <p className="font-display text-right text-lg">{formatMoney(l.unitCents * l.qty)}</p>
                {editable ? (
                  <div className="col-span-2 flex items-center gap-2">
                    <Stepper
                      size="sm"
                      value={l.qty}
                      name={l.name}
                      max={l.maxQty}
                      onChange={(n) => basket.setQty(l.key, n)}
                    />
                    <button
                      type="button"
                      onClick={() => basket.remove(l.key)}
                      className="min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-4"
                    >
                      Remove<span className="sr-only"> {l.name}</span>
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="kraft mt-3 rounded-xl p-4 text-[0.95rem]">
            <p className="font-semibold">
              {formatPickup(drop.pickupDate, drop.pickupWindowStart, drop.pickupWindowEnd, true)}
            </p>
            <p>
              {drop.pickupPlace}, {drop.pickupAddress}
            </p>
            <p className="text-crust-soft mt-1">
              Free cancellation until {formatDeadlineShort(new Date(drop.cancelUntil))}
            </p>
          </div>
        </section>
      ))}
    </div>
  );
}

/** The basket drawer: side panel on desktop, sheet on phones. */
export function BasketDrawer({ tipPresets }: { tipPresets?: readonly number[] }) {
  const open = useBasketDrawer();
  const s = useBasket();
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref, basketDrawer.close);
  const mounted = useMounted();
  useEffect(() => {
    if (open) basket.pruneNow();
  }, [open]);
  if (!open || !mounted) return null;
  const n = itemCount(s);
  const sum = basketSummary(s);
  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close basket"
        onClick={basketDrawer.close}
        className="sheet-backdrop bg-espresso/45 absolute inset-0 h-full w-full cursor-default"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="basket-title"
        data-lenis-prevent
        className="sheet-panel bg-parchment text-crust absolute inset-x-0 bottom-0 flex max-h-[94dvh] flex-col rounded-t-[22px] md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[32rem] md:rounded-none md:rounded-l-[22px]"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 md:px-7">
          <div>
            <h2 id="basket-title" className="font-display text-3xl">
              Your basket
            </h2>
            {sum.groups.length > 1 && (
              <p className="text-crust-soft mt-1">
                {n} {n === 1 ? "item" : "items"} across {sum.groups.length} baskets
              </p>
            )}
          </div>
          <button
            type="button"
            data-autofocus
            onClick={basketDrawer.close}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold"
          >
            Close
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 4l12 12M16 4L4 16" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="px-5 pb-3 md:px-7">
          <CheckoutProgress step={1} />
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 md:px-7">
          {s.closedNotice.length > 0 && (
            <div role="status" className="bg-flour ring-wheat mb-4 rounded-xl p-4 ring-1">
              <p>
                Orders for {s.closedNotice.join(" and ")} have closed, so I took those items out of your
                basket.
              </p>
              <button
                type="button"
                onClick={basket.dismissNotice}
                className="mt-2 min-h-11 font-semibold underline underline-offset-4"
              >
                Okay
              </button>
            </div>
          )}
          {n === 0 ? (
            <div className="py-10 text-center">
              <p className="font-display text-2xl italic">Your basket is empty.</p>
              <Link href="/pre-order" onClick={basketDrawer.close} className="btn btn-primary mt-6">
                See what&rsquo;s open for pre-order
              </Link>
            </div>
          ) : (
            <>
              <BasketGroups s={s} />
              {sum.choices.length === 0 && (
                <p className="mt-4 rounded-xl bg-[#f6e3dc] p-4 text-[#7d2f1f]">
                  These pickups take payment differently, so they need separate checkouts. Remove one basket
                  to continue.
                </p>
              )}
              {sum.tipsAllowed && (
                <div className="mt-6">
                  <TipPicker value={s.tipCents} onChange={(c) => basket.setTip(c)} presets={tipPresets} />
                </div>
              )}
              <dl className="border-crust/15 mt-6 space-y-1.5 border-t pt-4">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd>{formatMoneyExact(sum.subtotal)}</dd>
                </div>
                {sum.tipsAllowed && (
                  <div className="flex justify-between">
                    <dt>Tip</dt>
                    <dd>{formatMoneyExact(sum.tip)}</dd>
                  </div>
                )}
                <div className="font-display flex justify-between text-2xl">
                  <dt>Total</dt>
                  <dd>{formatMoneyExact(sum.total)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
        {n > 0 && (
          <div className="border-crust/10 bg-parchment border-t px-5 py-4 md:px-7">
            {sum.choices.length > 0 ? (
              <Link
                href="/pre-order/checkout"
                onClick={basketDrawer.close}
                className="btn btn-primary w-full"
              >
                <span>
                  Continue · {formatMoneyExact(sum.total)}
                  <span className="sr-only">, to your details</span>
                </span>
                <span aria-hidden>→</span>
              </Link>
            ) : (
              <button type="button" disabled className="btn btn-primary w-full opacity-50">
                Continue to your details
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Global basket host: the drawer plus a floating button on phones and tablets. The floating
 * button reserves space at the bottom of the page (scroll padding) so it never hides a focused
 * field or the footer.
 */
export function BasketHost({ tipPresets }: { tipPresets?: readonly number[] }) {
  const s = useBasket();
  const n = itemCount(s);
  const pathname = usePathname();
  const show = n > 0 && !pathname.startsWith("/admin") && !pathname.startsWith("/pre-order/checkout");
  useEffect(() => {
    const root = document.documentElement;
    if (show && window.matchMedia("(max-width: 1023px)").matches) {
      root.style.scrollPaddingBottom = "6rem";
      document.body.style.paddingBottom = "5.5rem";
    }
    return () => {
      root.style.scrollPaddingBottom = "";
      document.body.style.paddingBottom = "";
    };
  }, [show]);
  return (
    <>
      {show && (
        <button
          type="button"
          onClick={() => basketDrawer.open()}
          className="bg-crust text-flour shadow-lift fixed right-4 bottom-4 z-[55] inline-flex min-h-14 items-center gap-3 rounded-full px-5 font-semibold lg:hidden"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          <BasketIcon className="size-6" />
          Basket
          <span className="bg-flour text-crust grid min-w-7 place-items-center rounded-full px-1.5 text-sm">
            {n}
            <span className="sr-only">{n === 1 ? " item" : " items"}</span>
          </span>
        </button>
      )}
      <BasketDrawer tipPresets={tipPresets} />
    </>
  );
}
