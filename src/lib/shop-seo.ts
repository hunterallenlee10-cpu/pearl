// Words and structured data for /pre-order, written from whatever drops are open.
import { siteUrl } from "./seo";
import { easternDate, formatDeadline } from "./time";
import { getImage } from "./images";
import type { ShopDrop } from "./shop-types";

const dropPhrase = (d: ShopDrop) =>
  d.kind === "weekly" ? `${d.basketLabel} bread` : `the ${d.basketLabel} menu`;

function listJoin(parts: string[]) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "Wednesday bread and the Christmas Eve menu are open." */
export function shopIntro(drops: ShopDrop[], legacyCampaign = false): string {
  if (!drops.length)
    return legacyCampaign
      ? "Holiday pre-orders are open, and cinnamon roll cakes can be ordered any time."
      : "Cinnamon roll cakes can be ordered any time, and pre-order drops open every week for pickup at the farmstand.";
  const phrases = drops.map(dropPhrase);
  const first = phrases[0].charAt(0).toUpperCase() + phrases[0].slice(1);
  const all = listJoin([first, ...phrases.slice(1)]);
  return `${all} ${drops.length === 1 ? "is" : "are"} open. Order ahead and pick up at the farmstand.`;
}

/** A 50 to 60 character title naming the open drops. */
export function shopTitle(drops: ShopDrop[]): string {
  const labels = drops.map((d) => d.basketLabel);
  const candidates = [
    ...(labels.length
      ? [
          `Pre-order ${listJoin(labels)} baking | Pearl Bakery, Leonardtown`,
          `Pre-order ${listJoin(labels)} | Pearl Bakery, Leonardtown MD`,
          `Pre-order ${listJoin(labels)} | Pearl Bakery, Leonardtown`,
          `Pre-order ${listJoin(labels)} sourdough | Pearl Bakery`,
          `Pre-order ${listJoin(labels)} | Pearl Bakery`,
        ]
      : []),
    "Pre-order sourdough and holiday baking | Pearl Bakery MD",
  ];
  return candidates.find((t) => t.length >= 50 && t.length <= 60) ?? candidates[candidates.length - 1];
}

export function shopMetaDescription(drops: ShopDrop[]): string {
  if (!drops.length)
    return "Pre-order sourdough, holiday baking and custom cinnamon roll cakes from Pearl Bakery, a farmstand bakery in Leonardtown, MD. Sign up to hear when the next drop opens.";
  const d = drops[0];
  const names = listJoin(drops.map(dropPhrase));
  return `Order ${names} from Pearl Bakery in Leonardtown, MD. Order by ${formatDeadline(new Date(d.closesAt))} and pick up at the farmstand on Medley's Neck Rd.`;
}

/** ItemList of Product + Offer for items in open drops. No ratings or reviews. */
export function shopJsonLd(drops: ShopDrop[]) {
  const items = drops.flatMap((d) => d.items.map((it) => ({ d, it })));
  if (!items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Pearl Bakery pre-order menu",
    itemListElement: items.map(({ d, it }, i) => {
      const photo = it.photos[0];
      const image =
        photo?.kind === "site"
          ? `${siteUrl}${getImage(photo.id).src}-${getImage(photo.id).widths[0]}.webp`
          : photo?.kind === "upload"
            ? photo.url
            : undefined;
      return {
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          name: it.name,
          ...(it.description ? { description: it.description } : {}),
          ...(image ? { image } : {}),
          url: `${siteUrl}/pre-order?item=${it.slug}&drop=${d.slug}`,
          brand: { "@type": "Brand", name: "Pearl Bakery" },
          offers: {
            "@type": "Offer",
            price: (it.priceCents / 100).toFixed(2),
            priceCurrency: "USD",
            availability: it.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
            priceValidUntil: easternDate(new Date(d.closesAt)),
            seller: { "@id": `${siteUrl}/#bakery` },
          },
        },
      };
    }),
  };
}
