import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { listProducts } from "@/lib/admin-data";
import { toPhotos } from "@/lib/drops";
import { formatMoney } from "@/lib/pricing";
import { Card, PageTitle } from "@/components/admin/bits";
import { ShopPhoto } from "@/components/shop/ShopPhoto";
import { ActionForm, Submit } from "@/components/admin/ui";
import { createProduct } from "@/app/admin/actions/menu";

export const metadata = { title: "Menu" };

export default async function MenuPage() {
  await requireAdmin();
  const products = await listProducts();
  const review = products.filter((p) => p.needsReview).length;
  return (
    <>
      <PageTitle
        title="Menu"
        sub={
          review
            ? `${review} item${review === 1 ? "" : "s"} marked "please check": they came from your old page, so look them over.`
            : "Everything you bake. Each drop picks from this list."
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-0 sm:p-0">
          <ul className="divide-crust/10 divide-y">
            {products.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/menu/${p.id}`}
                  className="hover:bg-parchment flex items-center gap-4 px-4 py-3 sm:px-6"
                >
                  <span className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-lg">
                    <ShopPhoto photo={toPhotos(p.photoPaths, p.name)[0]} name={p.name} sizes="56px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-crust-soft text-sm">
                      {formatMoney(p.basePriceCents)}
                      {p.options.length
                        ? ` · ${p.options.length} option${p.options.length === 1 ? "" : "s"}`
                        : ""}
                      {!p.active ? " · hidden" : ""}
                      {!p.allergensConfirmed ? " · allergens to confirm" : ""}
                    </span>
                  </span>
                  {p.needsReview ? (
                    <span className="bg-kraft rounded-full px-2.5 py-0.5 text-sm font-semibold">
                      Please check
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="self-start">
          <h2 className="font-display text-crust mb-3 text-2xl">Add an item</h2>
          <ActionForm action={createProduct} className="space-y-3">
            <div>
              <label htmlFor="new-name" className="font-semibold">
                Name
              </label>
              <input id="new-name" name="name" required maxLength={120} className="admin-field mt-1" />
            </div>
            <div>
              <label htmlFor="new-price" className="font-semibold">
                Price ($)
              </label>
              <input id="new-price" name="price" inputMode="decimal" required className="admin-field mt-1" />
            </div>
            <Submit pending="Adding…">Add and edit details</Submit>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
