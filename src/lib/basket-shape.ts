// Server-safe helpers for the slice of a drop the browser basket keeps.
import type { ShopDrop } from "./shop-types";

export type BasketDropShape = {
  id: string;
  slug: string;
  title: string;
  basketLabel: string;
  closesAt: string;
  cancelUntil: string;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  pickupPlace: string;
  pickupAddress: string;
  tipsEnabled: boolean;
  effectivePaymentMode: ShopDrop["effectivePaymentMode"];
};

export function toBasketDrop(d: ShopDrop): BasketDropShape {
  return {
    id: d.id,
    slug: d.slug,
    title: d.title,
    basketLabel: d.basketLabel,
    closesAt: d.closesAt,
    cancelUntil: d.cancelUntil,
    pickupDate: d.pickupDate,
    pickupWindowStart: d.pickupWindowStart,
    pickupWindowEnd: d.pickupWindowEnd,
    pickupPlace: d.pickupPlace,
    pickupAddress: d.pickupAddress,
    tipsEnabled: d.tipsEnabled,
    effectivePaymentMode: d.effectivePaymentMode,
  };
}
