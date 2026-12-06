// The bake list: how many of each thing to make for one pickup day, split by option.
// "Classic Sourdough: 14 (loaf shape: 5, boule: 9)"

export type BakeLine = { name: string; options: string[]; qty: number };
export type BakeTotal = {
  name: string;
  qty: number;
  /** how many had no options picked */
  plain: number;
  options: { label: string; qty: number }[];
};

export function bakeTotals(lines: BakeLine[]): BakeTotal[] {
  const byName = new Map<string, { qty: number; plain: number; options: Map<string, number> }>();
  for (const l of lines) {
    if (!(l.qty > 0)) continue;
    const t = byName.get(l.name) ?? { qty: 0, plain: 0, options: new Map() };
    t.qty += l.qty;
    if (!l.options.length) t.plain += l.qty;
    for (const o of l.options) t.options.set(o, (t.options.get(o) ?? 0) + l.qty);
    byName.set(l.name, t);
  }
  return [...byName.entries()]
    .map(([name, t]) => ({
      name,
      qty: t.qty,
      plain: t.plain,
      options: [...t.options.entries()]
        .map(([label, qty]) => ({ label, qty }))
        .sort((a, b) => b.qty - a.qty || a.label.localeCompare(b.label)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "boule: 9, loaf shape: 5", or "" for items without options */
export function bakeOptionsText(t: BakeTotal): string {
  if (!t.options.length) return "";
  const parts = t.options.map((o) => `${o.label.toLowerCase()}: ${o.qty}`);
  if (t.plain && t.plain !== t.qty) parts.push(`plain: ${t.plain}`);
  return parts.join(", ");
}

export function bakeLineText(t: BakeTotal): string {
  const opts = bakeOptionsText(t);
  return opts ? `${t.name}: ${t.qty} (${opts})` : `${t.name}: ${t.qty}`;
}
