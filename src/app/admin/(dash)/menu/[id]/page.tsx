import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getProduct } from "@/lib/admin-data";
import { toPhotos } from "@/lib/drops";
import { allergenChoices } from "@/content/shop-menu";
import { Card, PageTitle } from "@/components/admin/bits";
import { ProductForm } from "@/components/admin/ProductForm";
import { PhotoUploader } from "@/components/admin/PhotoUploader";
import { ShopPhoto } from "@/components/shop/ShopPhoto";
import { Submit } from "@/components/admin/ui";
import { photoAction } from "@/app/admin/actions/menu";

export const metadata = { title: "Menu item" };

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  const p = await getProduct(id);
  if (!p) notFound();
  return (
    <>
      <p className="mb-2">
        <Link href="/admin/menu" className="underline underline-offset-2">
          Menu
        </Link>
      </p>
      <PageTitle title={p.name} />
      {created ? (
        <p role="status" className="mb-4 rounded-xl bg-[#e3eedb] p-3 text-[#2d4a1f]">
          Added. Fill in the details, then add it to a drop.
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <ProductForm product={p} allergenChoices={allergenChoices} />
        <Card className="space-y-5 self-start">
          <h2 className="font-display text-crust text-2xl">Photos</h2>
          {p.photoPaths.length ? (
            <ul className="grid grid-cols-2 gap-3">
              {p.photoPaths.map((path, i) => (
                <li key={path}>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-xl">
                    <ShopPhoto photo={toPhotos([path], p.name)[0]} name={p.name} sizes="12rem" />
                    {i === 0 ? (
                      <span className="bg-flour/90 absolute top-2 left-2 rounded-full px-2 text-xs font-semibold">
                        Main
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3">
                    {i > 0 ? (
                      <form action={photoAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="path" value={path} />
                        <input type="hidden" name="op" value="first" />
                        <Submit className="min-h-11 text-sm underline underline-offset-2" pending="…">
                          Show first
                        </Submit>
                      </form>
                    ) : null}
                    <form action={photoAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="path" value={path} />
                      <input type="hidden" name="op" value="remove" />
                      <Submit
                        className="min-h-11 text-sm text-[#7d2f1f] underline underline-offset-2"
                        pending="…"
                      >
                        Remove<span className="sr-only"> photo {i + 1}</span>
                      </Submit>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-crust-soft">
              No photo yet. The shop shows a kraft card with a drawn loaf instead.
            </p>
          )}
          <PhotoUploader productId={p.id} />
        </Card>
      </div>
    </>
  );
}
