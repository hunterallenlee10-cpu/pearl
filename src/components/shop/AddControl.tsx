"use client";
import Link from "next/link";
import { basket, useBasket } from "@/lib/basket-store";
import { formatMoney } from "@/lib/pricing";
import { useNow } from "@/lib/use-now";
import type { BasketDropShape } from "@/lib/basket-shape";
import { Stepper } from "./Stepper";

type Props = {
  drop: BasketDropShape;
  item: {
    productId: string;
    slug: string;
    name: string;
    priceCents: number;
    hasOptions: boolean;
    remaining: number | null;
    soldOut: boolean;
  };
  sheetHref: string;
};

/**
 * "Add · $10" turns into the stepper once it's in the basket. Items with options open the product
 * sheet instead ("Choose options · $11").
 */
export function AddControl({ drop, item, sheetHref }: Props) {
  const state = useBasket();
  const lines = state.lines.filter((l) => l.dropId === drop.id && l.productId === item.productId);
  const inBasket = lines.reduce((n, l) => n + l.qty, 0);
  const plain = lines.find((l) => l.optionIds.length === 0);
  const now = useNow();
  const closed = now > 0 && Date.parse(drop.closesAt) <= now;

  if (item.soldOut || closed) {
    return (
      <button type="button" disabled className="btn btn-secondary w-full opacity-60 sm:w-auto">
        {item.soldOut ? "Sold out" : "Ordering closed"}
      </button>
    );
  }

  const status = inBasket > 0 && (
    <p className="text-wheat-ink text-sm font-semibold" aria-live="polite">
      {inBasket} in basket
    </p>
  );

  if (item.hasOptions) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href={sheetHref} scroll={false} className="btn btn-primary">
          Choose options · {formatMoney(item.priceCents)}
          <span className="sr-only"> for {item.name}</span>
        </Link>
        {status}
      </div>
    );
  }

  const add = (qty: number) =>
    basket.add(
      drop,
      {
        dropId: drop.id,
        productId: item.productId,
        slug: item.slug,
        name: item.name,
        optionIds: [],
        optionLabels: [],
        unitCents: item.priceCents,
        maxQty: item.remaining,
      },
      qty,
    );

  if (!plain) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-primary" onClick={() => add(1)}>
          Add · {formatMoney(item.priceCents)}
          <span className="sr-only"> {item.name} to your basket</span>
        </button>
        {status}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Stepper
        value={plain.qty}
        name={item.name}
        max={item.remaining}
        onChange={(n) => basket.setQty(plain.key, n)}
      />
      {status}
    </div>
  );
}
