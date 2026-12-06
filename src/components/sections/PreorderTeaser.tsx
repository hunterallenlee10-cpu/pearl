import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { GinghamMenuCard } from "@/components/preorder/GinghamMenuCard";
import { PickupTicket } from "@/components/shop/PickupTicket";
import { CountdownChip } from "@/components/shop/CountdownChip";
import { NotifyBlock } from "@/components/shop/NotifyBlock";
import { getActiveCampaign } from "@/lib/campaigns";
import { getShopData } from "@/lib/drops";
import { shopIntro } from "@/lib/shop-seo";
import { formatDeadlineShort, formatPickup } from "@/lib/time";
import type { ShopData } from "@/lib/shop-types";
import { cinnamonRollCake } from "@/content/preorders";

/**
 * The homepage pre-order section, read from the open drops (cached, refreshed whenever she changes
 * a drop). One open drop: its pickup ticket. Several: a ticket for each. None: the evergreen
 * Cinnamon Roll Cake with the "Never miss the next drop." signup. Without the database, the old
 * seasonal campaign from preorders.ts still shows while it runs.
 */
export async function PreorderTeaser({ now = new Date() }: { now?: Date }) {
  const shop = await getShopData().catch(() => null);
  if (shop?.drops.length) return <DropsTeaser shop={shop} />;
  const campaign = shop?.source === "database" ? null : getActiveCampaign(now);

  if (campaign) {
    return (
      <section
        aria-labelledby="preorder-title"
        className="bg-parchment relative overflow-hidden py-24 md:py-32"
      >
        <div className="container-page grid items-center gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow text-wheat-ink" data-reveal>
              Pre-orders are open
            </p>
            <h2 id="preorder-title" className="display-lg mt-4" data-reveal>
              {campaign.shortTitle}, <em className="italic">baked for your table.</em>
            </h2>
            <p className="mt-6 max-w-md text-lg" data-reveal>
              Sourdough, dinner rolls, pies, cakes and cookies, ready to pick up at the stand the day before
              Thanksgiving.
            </p>
            <dl className="mt-8 grid max-w-md gap-3 text-base" data-reveal>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 font-semibold">Order by</dt>
                <dd>Midnight Sunday, Nov 22</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 font-semibold">Pick up</dt>
                <dd>
                  {campaign.pickup.date}, {campaign.pickup.window}
                </dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 font-semibold">Note</dt>
                <dd>Quantities are limited. It&rsquo;s reserved once you get my confirmation email.</dd>
              </div>
            </dl>
            <Link href="/pre-order" className="btn btn-primary mt-10" data-reveal>
              Request a Thanksgiving order <span aria-hidden>→</span>
            </Link>
          </div>
          <div className="lg:col-span-7" data-reveal>
            <div className="mx-auto max-w-2xl -rotate-1 transition-transform duration-700 ease-(--ease-dough) hover:rotate-0">
              <GinghamMenuCard campaign={campaign} />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="preorder-title"
      className="bg-parchment relative overflow-hidden py-24 md:py-32"
    >
      <div className="container-page grid items-center gap-14 md:grid-cols-2">
        <div
          className="shadow-lift relative aspect-[4/5] overflow-hidden rounded-[var(--radius-card)]"
          data-reveal
          data-cursor="view"
        >
          <Img
            id={cinnamonRollCake.image}
            fill
            sizes="(min-width: 768px) 45vw, 92vw"
            className="h-full w-full"
          />
          <span className="bg-flour font-hand text-crust shadow-soft absolute top-4 left-4 rounded-full px-4 py-2 text-xl">
            {cinnamonRollCake.badge}
          </span>
        </div>
        <div>
          <p className="eyebrow text-wheat-ink" data-reveal>
            Pre-order only
          </p>
          <h2 id="preorder-title" className="display-lg mt-4" data-reveal>
            Cinnamon roll <em className="italic">cakes.</em>
          </h2>
          <p className="mt-6 max-w-lg text-lg" data-reveal>
            {cinnamonRollCake.description}
          </p>
          <Link href="/pre-order#cake-builder" className="btn btn-primary mt-10" data-reveal>
            Build your cake <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
      {shop?.source === "database" && (
        <div className="container-page mt-16" data-reveal>
          <NotifyBlock source="home_teaser" tone="flour" />
        </div>
      )}
    </section>
  );
}

function DropsTeaser({ shop }: { shop: ShopData }) {
  const { drops, at } = shop;
  const [first, ...rest] = drops;
  const one = rest.length ? null : first;
  return (
    <section
      aria-labelledby="preorder-title"
      className="bg-parchment relative overflow-hidden py-24 md:py-32"
    >
      <div className="container-page grid items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="eyebrow text-wheat-ink" data-reveal>
            Pre-orders are open
          </p>
          <h2 id="preorder-title" className="display-lg mt-4" data-reveal>
            {one ? (
              <>
                {one.kind === "weekly" ? `${one.basketLabel} bread` : one.basketLabel},{" "}
                <em className="italic">baked for your table.</em>
              </>
            ) : (
              <>
                Order ahead, <em className="italic">baked for your table.</em>
              </>
            )}
          </h2>
          <p className="mt-6 max-w-md text-lg" data-reveal>
            {shopIntro(drops)}
          </p>
          <Link href="/pre-order" className="btn btn-primary mt-10" data-reveal>
            {one ? `Order for ${one.basketLabel}` : "See what's open"} <span aria-hidden>→</span>
          </Link>
        </div>
        <div className="lg:col-span-7">
          <div
            data-reveal
            className="mx-auto max-w-2xl -rotate-1 transition-transform duration-700 ease-(--ease-dough) hover:rotate-0"
          >
            <PickupTicket drop={first} at={at} headingLevel={3} />
          </div>
          {rest.length > 0 && (
            <div
              data-reveal
              className="bg-flour ring-crust/10 mx-auto mt-8 max-w-2xl rounded-[var(--radius-card)] p-6 ring-1 sm:px-8"
            >
              <h3 className="eyebrow text-wheat-ink">Also open</h3>
              <ul className="divide-crust/10 mt-2 divide-y">
                {rest.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
                    <div className="min-w-0">
                      <Link
                        href={`/pre-order#drop-${d.slug}`}
                        className="font-display text-2xl leading-tight underline-offset-4 hover:underline"
                      >
                        {d.title}
                      </Link>
                      <p className="text-crust-soft mt-1">
                        Order by {formatDeadlineShort(new Date(d.closesAt))} · Pick up{" "}
                        {formatPickup(d.pickupDate, d.pickupWindowStart, d.pickupWindowEnd, true)}
                      </p>
                    </div>
                    <CountdownChip closesAt={d.closesAt} at={at} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div className="container-page mt-16" data-reveal>
        <NotifyBlock source="home_teaser" tone="flour" />
      </div>
    </section>
  );
}
