import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { listProducts } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { stripeConfig } from "@/lib/config";
import { PageTitle } from "@/components/admin/bits";
import { DropForm } from "@/components/admin/DropForm";

export const metadata = { title: "New drop" };

export default async function NewDropPage() {
  await requireAdmin();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  return (
    <>
      <p className="mb-2">
        <Link href="/admin/drops" className="underline underline-offset-2">
          Drops
        </Link>
      </p>
      <PageTitle
        title="New drop"
        sub="It starts as a draft, so nobody sees it until you open it or schedule it."
      />
      <DropForm
        drop={null}
        items={[]}
        products={products}
        defaults={{
          place: settings.pickup.place,
          address: settings.pickup.address,
          tips: settings.tips.defaultEnabled,
        }}
        stripeReady={stripeConfig().ready}
      />
    </>
  );
}
