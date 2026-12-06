// Shapes the shop passes from the server to the browser. Plain JSON only.

export type ShopOption = {
  id: string;
  key: string;
  groupLabel: string;
  label: string;
  helpText: string | null;
  offLabel: string | null;
  priceDeltaCents: number;
  kind: "checkbox" | "radio";
};

export type ShopPhoto =
  { kind: "site"; id: string } | { kind: "upload"; url: string; width: number; height: number; alt: string };

export type ShopItem = {
  productId: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  /** null = not confirmed yet ("ask me about allergens") */
  allergens: string[] | null;
  photos: ShopPhoto[];
  photoIsExample: boolean;
  photoCaption: string | null;
  options: ShopOption[];
  maxQty: number | null;
  remaining: number | null;
  soldOut: boolean;
};

export type PaymentMode = "online" | "at_pickup" | "both";
export type DropStatus = "draft" | "scheduled" | "open" | "closed" | "archived";

export type ShopDrop = {
  id: string;
  slug: string;
  title: string;
  basketLabel: string;
  kind: "weekly" | "one_off";
  status: DropStatus;
  opensAt: string;
  closesAt: string;
  cancelUntil: string;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  pickupPlace: string;
  pickupAddress: string;
  /** What she chose for the drop. */
  paymentMode: PaymentMode;
  /** What the shop can actually do right now (online needs Stripe keys). */
  effectivePaymentMode: PaymentMode;
  tipsEnabled: boolean;
  intro: string | null;
  items: ShopItem[];
};

export type ShopSource = "database" | "fallback";

export type ShopData = {
  source: ShopSource;
  drops: ShopDrop[];
  /** When the data was read (ISO), for the countdown's first render. */
  at: string;
  /** Her tip buttons, from the dashboard's settings. */
  tipPresetsCents?: number[];
};
