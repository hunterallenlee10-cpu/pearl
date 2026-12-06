"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { basket, basketDrawer } from "@/lib/basket-store";
import { formatDelta, formatMoney, formatMoneyExact, unitPriceCents } from "@/lib/pricing";
import { formatDeadlineLong, formatPickup } from "@/lib/time";
import type { ShopDrop } from "@/lib/shop-types";
import type { BasketDropShape } from "@/lib/basket-shape";
import { business } from "@/content/business";
import { useNow } from "@/lib/use-now";
import { Stepper } from "./Stepper";

export type SheetDrop = { drop: ShopDrop; basketDrop: BasketDropShape };

function useFocusTrap(open: boolean, ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    const focusables = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (
        e.shiftKey &&
        (document.activeElement === first || !ref.current?.contains(document.activeElement))
      ) {
        e.preventDefault();
        last.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last || !ref.current?.contains(document.activeElement))
      ) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, ref, onClose]);
}
export { useFocusTrap };

const noop = () => () => {};
/** True once running in the browser, so overlays can portal to <body> above the page. */
export function useMounted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/**
 * The product view: a bottom sheet on phones, a side panel on desktop. Opened by
 * ?item=slug&drop=slug so it can be shared; Escape or the close button clears the URL.
 */
export function ProductSheet({
  drops,
  galleries,
}: {
  drops: SheetDrop[];
  galleries: Record<string, ReactNode>;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const itemSlug = params.get("item");
  const dropKey = params.get("drop");
  const found = useMemo(() => {
    if (!itemSlug) return null;
    const d =
      drops.find((x) => x.drop.slug === dropKey || x.drop.id === dropKey) ??
      drops.find((x) => x.drop.items.some((i) => i.slug === itemSlug));
    const item = d?.drop.items.find((i) => i.slug === itemSlug);
    return d && item ? { ...d, item } : null;
  }, [drops, itemSlug, dropKey]);

  const ref = useRef<HTMLDivElement>(null);
  const close = useMemo(
    () => () => {
      const next = new URLSearchParams(params.toString());
      next.delete("item");
      next.delete("drop");
      const q = next.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );
  useFocusTrap(!!found, ref, close);
  const mounted = useMounted();

  if (!found || !mounted) return null;
  return createPortal(
    <SheetBody
      key={`${found.drop.id}:${found.item.slug}`}
      {...found}
      gallery={galleries[`${found.drop.id}:${found.item.slug}`]}
      close={close}
      panelRef={ref}
    />,
    document.body,
  );
}

function SheetBody({
  drop,
  basketDrop,
  item,
  gallery,
  close,
  panelRef,
}: SheetDrop & {
  item: ShopDrop["items"][number];
  gallery: ReactNode;
  close: () => void;
  panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const unit = unitPriceCents(item, selected);
  const groups = [...new Set(item.options.map((o) => o.groupLabel))];
  const now = useNow();
  const closed = now > 0 && Date.parse(drop.closesAt) <= now;
  const disabled = item.soldOut || closed;
  const titleId = `sheet-title-${item.slug}`;

  const toggle = (id: string, kind: "checkbox" | "radio", group: string) =>
    setSelected((s) => {
      if (kind === "checkbox") return s.includes(id) ? s.filter((x) => x !== id) : [...s, id];
      const sameGroup = item.options.filter((o) => o.groupLabel === group).map((o) => o.id);
      return [...s.filter((x) => !sameGroup.includes(x)), id];
    });

  const addToBasket = () => {
    const chosen = item.options.filter((o) => selected.includes(o.id));
    basket.add(
      basketDrop,
      {
        dropId: drop.id,
        productId: item.productId,
        slug: item.slug,
        name: item.name,
        optionIds: chosen.map((o) => o.id),
        optionLabels: chosen.map((o) => o.label),
        unitCents: unit,
        maxQty: item.remaining,
      },
      qty,
    );
    setAdded(true);
  };

  return (
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={close}
        className="sheet-backdrop bg-espresso/45 absolute inset-0 h-full w-full cursor-default backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-lenis-prevent
        className="sheet-panel bg-flour text-crust absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[22px] shadow-[0_-20px_60px_-20px_rgb(42_27_18/0.5)] md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[30rem] md:rounded-none md:rounded-l-[22px]"
      >
        <div className="relative flex items-center justify-end px-3 pt-2 pb-1 md:px-5 md:pt-4">
          <span
            aria-hidden
            className="bg-crust/20 absolute top-2 left-1/2 h-1.5 w-12 -translate-x-1/2 rounded-full md:hidden"
          />
          <button
            type="button"
            onClick={close}
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold md:mt-0"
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
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-10 md:px-7">
          {gallery}
          <div className="mt-5 flex items-start justify-between gap-4">
            <h2
              id={titleId}
              tabIndex={-1}
              data-autofocus
              className="font-display text-[2rem] leading-tight focus:outline-none focus-visible:shadow-none focus-visible:outline-none"
            >
              {item.name}
            </h2>
            <p className="font-display shrink-0 text-2xl">{formatMoney(item.priceCents)}</p>
          </div>
          {item.description && <p className="mt-3 text-lg leading-relaxed">{item.description}</p>}

          <ul className="kraft mt-5 space-y-1.5 rounded-xl p-4 text-[0.95rem]">
            <li>
              <span className="font-semibold">Pick up:</span>{" "}
              {formatPickup(drop.pickupDate, drop.pickupWindowStart, drop.pickupWindowEnd)} at{" "}
              {drop.pickupPlace}
            </li>
            <li>
              {item.allergens ? (
                item.allergens.length ? (
                  <>
                    <span className="font-semibold">Allergens:</span> Contains {item.allergens.join(", ")}.
                  </>
                ) : (
                  <>
                    <span className="font-semibold">Allergens:</span> none listed.
                  </>
                )
              ) : (
                <>
                  <span className="font-semibold">Allergens:</span> please ask me before you order (
                  <a
                    className="font-semibold underline"
                    href={`mailto:${business.email}?subject=${encodeURIComponent(`Allergens: ${item.name}`)}`}
                  >
                    email {business.email}
                  </a>
                  )
                </>
              )}
            </li>
            <li>Cancel until {formatDeadlineLong(new Date(drop.cancelUntil))}. Pickup only, no shipping.</li>
          </ul>
          {groups.map((g) => {
            const opts = item.options.filter((o) => o.groupLabel === g);
            return (
              <fieldset key={g} className="mt-6">
                <legend className="eyebrow text-wheat-ink">{g}</legend>
                <div className="mt-3 space-y-2">
                  {opts.map((o) => (
                    <label
                      key={o.id}
                      className="has-[:checked]:ring-crust has-[:focus-visible]:outline-wheat ring-crust/20 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl bg-white/60 px-4 py-3 ring-1 has-[:checked]:ring-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2"
                    >
                      <input
                        type={o.kind}
                        name={`opt-${item.slug}-${g}`}
                        checked={selected.includes(o.id)}
                        onChange={() => toggle(o.id, o.kind, g)}
                        className="accent-crust size-5 shrink-0"
                      />
                      <span className="flex-1">
                        <span className="block font-semibold">{o.label}</span>
                        {o.helpText && <span className="text-crust-soft block text-sm">{o.helpText}</span>}
                      </span>
                      <span className="text-crust-soft text-sm font-semibold">
                        {formatDelta(o.priceDeltaCents)}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
        <div className="border-crust/10 bg-flour relative flex flex-wrap items-center gap-3 border-t px-5 py-4 before:pointer-events-none before:absolute before:inset-x-0 before:-top-10 before:h-10 before:bg-gradient-to-t before:from-[var(--color-flour)] before:to-transparent md:px-7">
          {added ? (
            <div className="flex w-full flex-wrap items-center gap-3" role="status">
              <p className="font-semibold">Added to your {drop.basketLabel} basket.</p>
              <div className="ml-auto flex gap-2">
                <button type="button" className="btn btn-secondary" onClick={close}>
                  Keep shopping
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    close();
                    basketDrawer.open();
                  }}
                >
                  View basket
                </button>
              </div>
            </div>
          ) : (
            <>
              <Stepper value={qty} min={1} onChange={setQty} name={item.name} max={item.remaining} />
              <button
                type="button"
                className="btn btn-primary flex-1"
                disabled={disabled}
                onClick={addToBasket}
              >
                {item.soldOut
                  ? "Sold out"
                  : closed
                    ? "Ordering closed"
                    : `Add to basket · ${formatMoneyExact(unit * qty)}`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
