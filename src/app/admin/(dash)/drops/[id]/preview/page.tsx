import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { loadDrops } from "@/lib/drops";
import { PickupTicket } from "@/components/shop/PickupTicket";
import { ShopPhoto } from "@/components/shop/ShopPhoto";
import { formatMoney } from "@/lib/pricing";

export const metadata = { title: "Preview" };

/** The drop as customers will see it on the shop page (add buttons left out). */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const now = new Date();
  const [d] = await loadDrops({ ids: [id] }, now);
  if (!d) notFound();
  return (
    <>
      <h1 className="font-display text-crust mb-3 text-4xl">Preview</h1>
      <p className="bg-kraft mb-6 rounded-xl p-3">
        Preview only.{" "}
        {d.status === "open"
          ? "This drop is open on the shop now."
          : "Customers can't see this drop until it opens."}{" "}
        <Link href={`/admin/drops/${d.id}`} className="font-semibold underline underline-offset-2">
          Back to editing
        </Link>
      </p>
      <div className="bg-parchment rounded-[var(--radius-card)] py-4">
        <div className="max-w-4xl">
          <PickupTicket drop={d} at={now.toISOString()} headingId="preview-title" />
        </div>
        {d.intro ? <p className="mt-8 max-w-2xl text-lg">{d.intro}</p> : null}
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {d.items.map((it) => (
            <li
              key={it.productId}
              className="bg-flour overflow-hidden rounded-[var(--radius-card)] shadow-sm"
            >
              <div className="relative aspect-[4/5]">
                <ShopPhoto
                  photo={it.photos[0]}
                  name={it.name}
                  sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 90vw"
                />
                {it.photoIsExample && it.photos[0] ? (
                  <span className="bg-flour/90 absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-semibold">
                    Example photo
                  </span>
                ) : null}
              </div>
              <div className="p-5">
                <p className="font-display text-2xl">{it.name}</p>
                <p className="font-display text-crust text-xl">{formatMoney(it.priceCents)}</p>
                <p className="text-crust-soft mt-1">{it.description}</p>
                {it.options.length ? (
                  <p className="mt-2 text-sm">Options: {it.options.map((o) => o.label).join(", ")}</p>
                ) : null}
                {it.allergens ? (
                  <p className="mt-1 text-sm">Allergens: {it.allergens.join(", ") || "none listed"}</p>
                ) : (
                  <p className="text-crust-soft mt-1 text-sm">
                    Allergens not shown until you confirm them on the menu.
                  </p>
                )}
                {it.maxQty != null ? (
                  <p className="text-crust-soft mt-1 text-sm">
                    Limit {it.maxQty}, {it.remaining} left
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
