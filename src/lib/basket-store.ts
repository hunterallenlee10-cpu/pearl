"use client";
// The basket lives in the browser (localStorage), shared by the nav button, the shop cards, the
// basket drawer and checkout. Prices here are for display; the server re-prices every line.

import { useSyncExternalStore } from "react";
import { clampQty, clampTip } from "./pricing";
import type { PaymentMode } from "./shop-types";

const KEY = "pearl:basket:v1";

export type BasketDrop = {
  id: string;
  slug: string;
  title: string;
  basketLabel: string;
  closesAt: string;
  cancelUntil: string;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  pickupPlace: string;
  pickupAddress: string;
  tipsEnabled: boolean;
  effectivePaymentMode: PaymentMode;
};

export type BasketLine = {
  key: string;
  dropId: string;
  productId: string;
  slug: string;
  name: string;
  optionIds: string[];
  optionLabels: string[];
  unitCents: number;
  qty: number;
  maxQty: number | null;
};

export type BasketState = {
  lines: BasketLine[];
  drops: Record<string, BasketDrop>;
  /** null = not chosen yet, 0 = no tip */
  tipCents: number | null;
  /** Titles of drops that closed while their items sat in the basket. */
  closedNotice: string[];
};

const EMPTY: BasketState = { lines: [], drops: {}, tipCents: null, closedNotice: [] };
let state: BasketState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function read(): BasketState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const s = JSON.parse(raw) as BasketState;
    if (!Array.isArray(s.lines) || typeof s.drops !== "object") return EMPTY;
    return { ...EMPTY, ...s };
  } catch {
    return EMPTY;
  }
}

function write(next: BasketState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private mode or storage full: the basket still works for this page view
  }
  for (const l of listeners) l();
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = prune(read(), new Date());
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    state = read();
    for (const l of listeners) l();
  });
}

/** Drop lines whose drop has closed, and remember which drops so the basket can say so gently. */
export function prune(s: BasketState, now: Date): BasketState {
  const closed = Object.values(s.drops).filter((d) => Date.parse(d.closesAt) <= now.getTime());
  if (!closed.length) return s;
  const ids = new Set(closed.map((d) => d.id));
  const hadLines = closed.filter((d) => s.lines.some((l) => l.dropId === d.id)).map((d) => d.title);
  const drops = { ...s.drops };
  for (const id of ids) delete drops[id];
  return {
    ...s,
    lines: s.lines.filter((l) => !ids.has(l.dropId)),
    drops,
    closedNotice: [...new Set([...s.closedNotice, ...hadLines])],
  };
}

export const lineKey = (dropId: string, productId: string, optionIds: string[]) =>
  [dropId, productId, ...[...optionIds].sort()].join("|");

export const basket = {
  get(): BasketState {
    ensureLoaded();
    return state;
  },
  subscribe(fn: () => void) {
    ensureLoaded();
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  add(drop: BasketDrop, line: Omit<BasketLine, "key" | "qty">, qty = 1) {
    ensureLoaded();
    const key = lineKey(line.dropId, line.productId, line.optionIds);
    const existing = state.lines.find((l) => l.key === key);
    const cap = (n: number) => (line.maxQty != null ? Math.min(n, line.maxQty) : n);
    const lines = existing
      ? state.lines.map((l) => (l.key === key ? { ...l, ...line, qty: cap(clampQty(l.qty + qty)) } : l))
      : [...state.lines, { ...line, key, qty: cap(clampQty(qty)) }];
    write({ ...state, lines: lines.filter((l) => l.qty > 0), drops: { ...state.drops, [drop.id]: drop } });
  },
  setQty(key: string, qty: number) {
    ensureLoaded();
    const lines = state.lines
      .map((l) =>
        l.key === key
          ? { ...l, qty: l.maxQty != null ? Math.min(clampQty(qty), l.maxQty) : clampQty(qty) }
          : l,
      )
      .filter((l) => l.qty > 0);
    const used = new Set(lines.map((l) => l.dropId));
    const drops = Object.fromEntries(Object.entries(state.drops).filter(([id]) => used.has(id)));
    write({ ...state, lines, drops });
  },
  remove(key: string) {
    basket.setQty(key, 0);
  },
  setTip(cents: number | null) {
    ensureLoaded();
    write({ ...state, tipCents: cents === null ? null : clampTip(cents) });
  },
  dismissNotice() {
    ensureLoaded();
    write({ ...state, closedNotice: [] });
  },
  clear() {
    ensureLoaded();
    write({ ...EMPTY });
  },
  /** Re-check deadlines (called on open and every minute while the shop is open). */
  pruneNow() {
    ensureLoaded();
    const next = prune(state, new Date());
    if (next !== state) write(next);
  },
};

export function useBasket(): BasketState {
  return useSyncExternalStore(basket.subscribe, basket.get, () => EMPTY);
}

export function itemCount(s: BasketState): number {
  return s.lines.reduce((n, l) => n + l.qty, 0);
}

/** Groups of lines per drop, earliest pickup first. */
export function groupsOf(s: BasketState) {
  return Object.values(s.drops)
    .map((drop) => ({ drop, lines: s.lines.filter((l) => l.dropId === drop.id) }))
    .filter((g) => g.lines.length)
    .sort(
      (a, b) =>
        a.drop.pickupDate.localeCompare(b.drop.pickupDate) || a.drop.closesAt.localeCompare(b.drop.closesAt),
    );
}

// ── drawer open/close, shared by every basket button ──
let drawerOpen = false;
const drawerListeners = new Set<() => void>();
export const basketDrawer = {
  open() {
    drawerOpen = true;
    for (const l of drawerListeners) l();
  },
  close() {
    drawerOpen = false;
    for (const l of drawerListeners) l();
  },
  subscribe(fn: () => void) {
    drawerListeners.add(fn);
    return () => drawerListeners.delete(fn);
  },
  get: () => drawerOpen,
};
export function useBasketDrawer(): boolean {
  return useSyncExternalStore(basketDrawer.subscribe, basketDrawer.get, () => false);
}
