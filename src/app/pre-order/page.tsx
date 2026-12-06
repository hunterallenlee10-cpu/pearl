import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { GinghamMenuCard } from "@/components/preorder/GinghamMenuCard";
import { PreorderForm } from "@/components/preorder/PreorderForm";
import { CakeBuilder } from "@/components/preorder/CakeBuilder";
import { RequestForm } from "@/components/preorder/RequestForm";
import { Img } from "@/components/ui/Img";
import { PickupTicket } from "@/components/shop/PickupTicket";
import { ProductCard } from "@/components/shop/ProductCard";
import { ProductSheet, type SheetDrop } from "@/components/shop/ProductSheet";
import { ShopPhoto } from "@/components/shop/ShopPhoto";
import { NotifyBlock } from "@/components/shop/NotifyBlock";
import { getActiveCampaign, hasRealUrl } from "@/lib/campaigns";
import { getShopData } from "@/lib/drops";
import { toBasketDrop } from "@/lib/basket-shape";
import { shopIntro, shopJsonLd, shopMetaDescription, shopTitle } from "@/lib/shop-seo";
import { cinnamonRollCake, pastSpecials } from "@/content/preorders";
import { business } from "@/content/business";
import { pageMeta } from "@/lib/seo";
import type { ShopDrop } from "@/lib/shop-types";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { drops } = await getShopData();
  const title = shopTitle(drops);
  const meta = pageMeta({ title, description: shopMetaDescription(drops), path: "/pre-order" });
  return { ...meta, title: { absolute: title } };
}

function Gallery({ drop, item }: { drop: ShopDrop; item: ShopDrop["items"][number] }) {
  const photos = item.photos.length ? item.photos : [undefined];
  return (
    <div className="-mx-5 flex snap-x snap-mandatory [scrollbar-width:thin] gap-3 overflow-x-auto px-5 pt-1 pb-2 md:-mx-7 md:px-7">
      {photos.map((p, i) => (
        <div
          key={i}
          className={`relative aspect-[4/5] shrink-0 snap-center overflow-hidden rounded-[var(--radius-card)] ${photos.length > 1 ? "w-[78%]" : "w-full"}`}
        >
          <ShopPhoto photo={p} name={item.name} sizes="(min-width: 768px) 26rem, 80vw" />
          <span className="absolute top-3 left-3 flex gap-2">
            {item.photoIsExample && p && (
              <span className="bg-flour/90 rounded-full px-3 py-1 text-xs font-semibold">Example photo</span>
            )}
          </span>
          {item.photoCaption && p && (
            <span className="font-hand bg-flour/90 absolute bottom-3 left-3 rounded-full px-3 py-0.5 text-lg">
              {item.photoCaption}
            </span>
          )}
        </div>
      ))}
      <span className="sr-only">{`${drop.title}: ${item.name}`}</span>
    </div>
  );
}

export default async function PreorderPage() {
  const shop = await getShopData();
  const { drops, at } = shop;
  // The old hand-confirmed campaign flow still works when the database isn't connected.
  const campaign = shop.source === "fallback" ? getActiveCampaign(new Date(at)) : null;
  const sheetDrops: SheetDrop[] = drops.map((d) => ({ drop: d, basketDrop: toBasketDrop(d) }));
  const galleries = Object.fromEntries(
    drops.flatMap((d) =>
      d.items.map((it) => [`${d.id}:${it.slug}`, <Gallery key={it.slug} drop={d} item={it} />]),
    ),
  );
  const jsonLd = shopJsonLd(drops);

  return (
    <>
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      )}
      <PageHeader
        eyebrow="Pre-order"
        title={
          <>
            Order <em className="italic">ahead.</em>
          </>
        }
        intro={shopIntro(drops, !!campaign)}
      >
        <nav
          aria-label="On this page"
          className="-mx-5 mt-6 flex [scrollbar-width:none] gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,#000_82%,transparent)] px-5 pb-1 sm:mx-0 sm:mt-8 sm:flex-wrap sm:overflow-visible sm:[mask-image:none] sm:px-0"
        >
          {drops.map((d) => (
            <a
              key={d.id}
              href={`#drop-${d.slug}`}
              className="btn btn-secondary min-h-11! shrink-0 px-4! py-2! text-sm sm:px-5!"
            >
              {d.basketLabel} menu
            </a>
          ))}
          {campaign && (
            <a href="#seasonal" className="btn btn-secondary min-h-11! shrink-0 px-4! py-2! text-sm sm:px-5!">
              {campaign.shortTitle} menu
            </a>
          )}
          <a
            href="#cake-builder"
            className="btn btn-secondary min-h-11! shrink-0 px-4! py-2! text-sm sm:px-5!"
          >
            Cinnamon roll cake builder
          </a>
          <a href="#custom" className="btn btn-secondary min-h-11! shrink-0 px-4! py-2! text-sm sm:px-5!">
            Something else
          </a>
        </nav>
        <NotifyBlock source="shop-top" compact className="mt-6 max-w-4xl sm:mt-10" />
      </PageHeader>

      {drops.map((d, i) => {
        const basketDrop = toBasketDrop(d);
        return (
          <section
            key={d.id}
            id={`drop-${d.slug}`}
            aria-labelledby={`drop-${d.slug}-title`}
            className={`${i % 2 === 0 ? "bg-parchment" : "bg-flour"} scroll-mt-24 py-16 md:py-24`}
          >
            <div className="container-page">
              <div className="max-w-4xl" data-reveal>
                <PickupTicket drop={d} at={at} headingId={`drop-${d.slug}-title`} />
              </div>
              {d.intro && <p className="mt-8 max-w-2xl text-lg">{d.intro}</p>}
              {shop.source === "fallback" && (
                <p className="text-crust-soft mt-6 max-w-2xl">
                  Add what you&rsquo;d like and send it as a request. Payment is at pickup (cash, Venmo or
                  PayPal), and your order is reserved once you get my confirmation email.
                </p>
              )}
              <h3 className="sr-only">{d.title}: what&rsquo;s on the menu</h3>
              <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                {d.items.map((it, j) => (
                  <li key={it.productId} className="flex">
                    <ProductCard drop={d} basketDrop={basketDrop} item={it} priority={i === 0 && j === 0} />
                  </li>
                ))}
              </ul>
              <p className="text-crust-soft mt-8 text-sm">
                Quantities are limited. Pickup only, at {d.pickupPlace}. Questions?{" "}
                <a href={`mailto:${business.email}`} className="text-crust font-semibold underline">
                  Email {business.email}
                </a>
              </p>
            </div>
          </section>
        );
      })}

      {drops.length === 0 && !campaign && (
        <section aria-labelledby="no-drops" className="bg-parchment py-16 md:py-24">
          <div className="container-page max-w-3xl">
            <h2 id="no-drops" className="display-md">
              Nothing open for pre-order <em className="italic">right now.</em>
            </h2>
            <p className="text-crust-soft mt-5 text-lg">
              The next drop goes up soon. Sign up above and you&rsquo;ll hear the moment it opens, or come by
              the farmstand: {business.hours.line.toLowerCase()}.
            </p>
          </div>
        </section>
      )}

      {campaign && (
        <section
          id="seasonal"
          aria-labelledby="seasonal-title"
          className="bg-parchment scroll-mt-24 py-20 md:py-28"
        >
          <div className="container-page grid gap-14 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <GinghamMenuCard campaign={campaign} headingLevel={2} />
              <div className="bg-flour shadow-soft mt-10 rounded-[var(--radius-card)] p-6 md:p-8">
                <h3 className="font-display text-2xl">How it works</h3>
                <ul className="mt-4 space-y-3">
                  {campaign.rules.map((r) => (
                    <li key={r} className="flex gap-3">
                      <span aria-hidden className="bg-wheat mt-2.5 size-1.5 shrink-0 rounded-full" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="lg:col-span-6">
              <h2 id="seasonal-title" className="sr-only">
                Request a {campaign.shortTitle} order
              </h2>
              <div className="bg-parchment rounded-[var(--radius-card)] lg:sticky lg:top-24">
                <p className="eyebrow text-wheat-ink">Request a {campaign.shortTitle} order</p>
                <p className="font-display mt-3 text-3xl leading-tight">{campaign.closesLabel}.</p>
                {hasRealUrl(campaign.formUrl) && (
                  <p className="mt-3">
                    Prefer Google Forms?{" "}
                    <a
                      href={campaign.formUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="decoration-wheat font-semibold underline underline-offset-4"
                    >
                      Use my order form <span aria-hidden>↗</span>
                    </a>
                  </p>
                )}
                <div className="mt-8">
                  <PreorderForm campaign={campaign} />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <section
        id="cake-builder"
        aria-labelledby="cake-title"
        className="bg-flour scroll-mt-24 py-20 md:py-28"
      >
        <div className="container-page">
          <div className="grid items-end gap-10 md:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="eyebrow text-wheat-ink">{cinnamonRollCake.badge}</p>
              <h2 id="cake-title" className="display-lg mt-4">
                Cinnamon roll <em className="italic">cakes.</em>
              </h2>
              <p className="mt-6 max-w-2xl text-lg">{cinnamonRollCake.description}</p>
            </div>
            <div className="shadow-lift relative ml-auto hidden aspect-[4/5] w-full max-w-[16rem] rotate-2 overflow-hidden rounded-[var(--radius-card)] md:block">
              <Img id={cinnamonRollCake.image} fill sizes="16rem" className="h-full w-full" />
            </div>
          </div>
          <div className="mt-16">
            <CakeBuilder />
          </div>
        </div>
      </section>

      <section
        id="custom"
        aria-labelledby="custom-title"
        className="bg-parchment scroll-mt-24 py-20 md:py-28"
      >
        <div className="container-page grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow text-wheat-ink">Something else?</p>
            <h2 id="custom-title" className="display-md mt-4">
              Cookie boxes, cookie cakes, a big order for an event…
            </h2>
            <p className="text-crust-soft mt-5 text-lg">
              Send me what you have in mind and I&rsquo;ll let you know what I can do.
            </p>
            {/* [CONFIRM: does she take custom orders beyond cinnamon roll cakes and seasonal menus?] */}
            <ul className="mt-10 grid grid-cols-2 gap-4">
              {pastSpecials.slice(0, 4).map((p) => (
                <li key={p.title}>
                  <div className="shadow-soft relative aspect-square overflow-hidden rounded-[var(--radius-card)]">
                    <Img id={p.image} fill sizes="(min-width: 1024px) 18vw, 45vw" className="h-full w-full" />
                  </div>
                  <p className="mt-2 font-semibold">{p.title}</p>
                  <p className="text-crust-soft text-sm">{p.detail}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-6 lg:col-start-7">
            <RequestForm
              kind="custom"
              submitLabel="Send my request"
              notesLabel="What do you have in mind?"
              notesRequired
              successNote="Thanks! I'll get back to you by email."
            />
          </div>
        </div>
      </section>

      <section aria-label="Sign up for drop alerts" className="bg-flour py-16 md:py-20">
        <div className="container-page max-w-5xl">
          <NotifyBlock source="shop-bottom" tone="kraft" />
        </div>
      </section>

      <Suspense fallback={null}>
        <ProductSheet drops={sheetDrops} galleries={galleries} />
      </Suspense>
    </>
  );
}
