import Link from "next/link";
import type { ShopDrop, ShopItem } from "@/lib/shop-types";
import type { BasketDropShape } from "@/lib/basket-shape";
import { formatMoney } from "@/lib/pricing";
import { ShopPhoto } from "./ShopPhoto";
import { AddControl } from "./AddControl";

export function sheetHref(drop: Pick<ShopDrop, "slug">, item: Pick<ShopItem, "slug">) {
  return `/pre-order?item=${item.slug}&drop=${drop.slug}`;
}

/** A product card: photo, name, price, one-line description, and the add button. */
export function ProductCard({
  drop,
  basketDrop,
  item,
  priority,
}: {
  drop: ShopDrop;
  basketDrop: BasketDropShape;
  item: ShopItem;
  priority?: boolean;
}) {
  const href = sheetHref(drop, item);
  const lowStock = item.remaining !== null && item.remaining > 0 && item.remaining <= 3;
  return (
    <article className="group bg-flour shadow-soft ring-crust/8 flex w-full flex-col overflow-hidden rounded-[var(--radius-card)] ring-1">
      <Link
        href={href}
        scroll={false}
        className="relative block aspect-[4/3] overflow-hidden rounded-none sm:aspect-[4/5]"
        tabIndex={-1}
        aria-hidden
        data-cursor="view"
      >
        <span className="absolute inset-0 transition-transform duration-700 ease-(--ease-dough) group-hover:scale-[1.03]">
          <ShopPhoto
            photo={item.photos[0]}
            name={item.name}
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 92vw"
            priority={priority}
          />
        </span>
        <span className="absolute top-3 left-3 flex flex-wrap gap-2">
          {item.soldOut && (
            <span className="bg-flour text-crust shadow-soft rounded-full px-3 py-1 text-sm font-semibold">
              Sold out
            </span>
          )}
          {lowStock && (
            <span className="bg-crust text-flour rounded-full px-3 py-1 text-sm font-semibold">
              Only {item.remaining} left
            </span>
          )}
          {item.photoIsExample && item.photos.length > 0 && (
            <span className="bg-flour/90 text-crust rounded-full px-3 py-1 text-xs font-semibold">
              Example photo
            </span>
          )}
        </span>
        {item.photoCaption && item.photos.length > 0 && (
          <span className="font-hand bg-flour/90 text-crust absolute bottom-3 left-3 rounded-full px-3 py-0.5 text-lg">
            {item.photoCaption}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-[1.6rem] leading-tight">
            <Link href={href} scroll={false} className="no-underline hover:underline">
              {item.name}
            </Link>
          </h3>
          <p className="font-display shrink-0 text-2xl">{formatMoney(item.priceCents)}</p>
        </div>
        {item.description && (
          <p className="text-crust-soft leading-snug">
            <span className="line-clamp-2">{item.description}</span>
            {item.description.length > 70 && (
              <Link
                href={href}
                scroll={false}
                className="text-crust mt-1 inline-block text-sm font-semibold underline underline-offset-4"
              >
                Details<span className="sr-only"> about {item.name}</span>
              </Link>
            )}
          </p>
        )}
        <div className="mt-auto pt-2">
          <AddControl
            drop={basketDrop}
            sheetHref={href}
            item={{
              productId: item.productId,
              slug: item.slug,
              name: item.name,
              priceCents: item.priceCents,
              hasOptions: item.options.length > 0,
              remaining: item.remaining,
              soldOut: item.soldOut,
            }}
          />
        </div>
      </div>
    </article>
  );
}
