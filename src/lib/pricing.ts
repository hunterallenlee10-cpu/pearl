// Money and basket arithmetic. Every amount is in whole cents.
// The browser uses these for display; the server re-prices every line from the database
// with the same functions before anything is charged.

import type { ShopItem, ShopOption } from "./shop-types";

export const TIP_PRESETS_CENTS = [100, 200, 500] as const;
export const MAX_TIP_CENTS = 10_000;
export const MAX_LINE_QTY = 24;

/** "$10", "$10.50" */
export function formatMoney(cents: number): string {
  const d = cents / 100;
  return `$${Number.isInteger(d) ? d : d.toFixed(2)}`;
}
/** "$11.00": used on the add-to-basket button and in totals. */
export function formatMoneyExact(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
/** "+$1", "Free" */
export function formatDelta(cents: number): string {
  return cents === 0 ? "Free" : `${cents > 0 ? "+" : "-"}${formatMoney(Math.abs(cents))}`;
}

export class PricingError extends Error {}

/** Validate a selection of option ids for an item: known, enabled, at most one per radio group. */
export function resolveOptions(item: Pick<ShopItem, "options" | "name">, optionIds: string[]): ShopOption[] {
  const unique = [...new Set(optionIds)];
  const chosen = unique.map((id) => {
    const o = item.options.find((x) => x.id === id);
    if (!o) throw new PricingError(`That option isn't available for ${item.name}.`);
    return o;
  });
  const radioGroups = new Map<string, number>();
  for (const o of chosen) {
    if (o.kind !== "radio") continue;
    radioGroups.set(o.groupLabel, (radioGroups.get(o.groupLabel) ?? 0) + 1);
  }
  for (const [g, n] of radioGroups) if (n > 1) throw new PricingError(`Pick one ${g.toLowerCase()}.`);
  return chosen.sort((a, b) => item.options.indexOf(a) - item.options.indexOf(b));
}

/** Price of one unit with the chosen options. */
export function unitPriceCents(
  item: Pick<ShopItem, "priceCents" | "options" | "name">,
  optionIds: string[],
): number {
  const opts = resolveOptions(item, optionIds);
  return Math.max(0, item.priceCents + opts.reduce((s, o) => s + o.priceDeltaCents, 0));
}

/** "Cinnamon swirl", "Loaf shape" (joined), or "" */
export function optionSummary(options: { label: string }[]): string {
  return options.map((o) => o.label).join(", ");
}

export function clampQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_LINE_QTY, Math.floor(n)));
}

export function clampTip(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.max(0, Math.min(MAX_TIP_CENTS, Math.round(cents)));
}

export type PricedLine = { unitPriceCents: number; qty: number };

export function subtotalCents(lines: PricedLine[]): number {
  return lines.reduce((s, l) => s + l.unitPriceCents * l.qty, 0);
}

export function totals(lines: PricedLine[], tipCents: number) {
  const subtotal = subtotalCents(lines);
  const tip = clampTip(tipCents);
  return { subtotal, tip, total: subtotal + tip };
}
