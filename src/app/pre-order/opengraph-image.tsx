import { renderOg, ogSize } from "@/lib/og";
import { getShopData } from "@/lib/drops";
import { shopIntro } from "@/lib/shop-seo";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "A three-tier cinnamon roll cake with sprinkles";
// Follows the open drops, so a shared link shows what can be ordered right now.
export const revalidate = 300;

export default async function Image() {
  const drops = (await getShopData().catch(() => null))?.drops ?? [];
  return renderOg({
    photo: "pre-order",
    title: drops.length ? "Pre-orders are open" : "Pre-orders & cinnamon roll cakes",
    sub: drops.length
      ? `${shopIntro(drops).split(". ")[0]} · Pearl Bakery`
      : "Weekly pre-order drops and custom cakes · Pearl Bakery",
  });
}
