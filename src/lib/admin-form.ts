import { easternParts, easternToUtc } from "./time";

// Converting between what the dashboard's form fields hold and what the database stores.

/** "12.50", "$12.5", "12" -> 1250. Empty -> null. Anything else -> NaN. */
export function dollarsToCents(v: FormDataEntryValue | null | undefined): number | null {
  const s = String(v ?? "")
    .trim()
    .replace(/^\$/, "")
    .replace(/,/g, "");
  if (!s) return null;
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

export function centsToDollars(c: number | null | undefined): string {
  if (c == null) return "";
  return c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2);
}

/** A stored UTC time as the value of an <input type="datetime-local">, in Eastern time. */
export function toEasternInput(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const p = easternParts(new Date(iso));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}`;
}

/** The value of a datetime-local field, read as Eastern time. */
export function fromEasternInput(v: FormDataEntryValue | null | undefined): Date | null {
  const m = String(v ?? "").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  return m ? easternToUtc(m[1], `${m[2]}:00`) : null;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const str = (v: FormDataEntryValue | null, max = 2000) =>
  String(v ?? "")
    .trim()
    .slice(0, max);
export const bool = (v: FormDataEntryValue | null) => v === "on" || v === "true" || v === "1";

/** What a dashboard form action reports back. */
export type ActionState = { ok: boolean; message: string; at?: number } | null;
export const done = (message: string): ActionState => ({ ok: true, message, at: Date.now() });
export const fail = (message: string): ActionState => ({ ok: false, message, at: Date.now() });
