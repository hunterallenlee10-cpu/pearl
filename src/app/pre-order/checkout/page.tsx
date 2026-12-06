import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckoutFlow } from "@/components/shop/CheckoutFlow";
import { getShopData } from "@/lib/drops";
import { stripeConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const shop = await getShopData();
  return (
    <section className="bg-parchment min-h-[70vh] pt-28 pb-20 md:pt-36 md:pb-28">
      <div className="container-page">
        <p className="eyebrow text-wheat-ink">Pre-order</p>
        <h1 className="display-md mt-3">
          Check<em className="italic">out.</em>
        </h1>
        <div className="mt-8">
          <Suspense fallback={<p className="text-crust-soft">Loading your basket…</p>}>
            <CheckoutFlow
              source={shop.source}
              cardReady={stripeConfig().ready}
              tipPresets={shop.tipPresetsCents}
            />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
