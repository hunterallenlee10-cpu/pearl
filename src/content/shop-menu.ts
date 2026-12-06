// Her pre-order menu as it stood on 6 December 2026, copied from her current ordering page.
// This file is the starting point only: `npm run seed:ovenbell` loads it into the database, and
// from then on she edits everything in the dashboard (/admin). The shop also falls back to this
// file, read-only, if the database can't be reached.
//
// Facts only. `allergens: null` means she hasn't confirmed them yet, and the shop says
// "ask me about allergens" instead of guessing. Keep her spelling and wording in descriptions.
// Plain, erasable TypeScript (no imports) so Node scripts can import it directly.

export type MenuOption = {
  key: string;
  groupLabel: string;
  label: string;
  helpText?: string;
  priceDeltaCents: number;
  kind: "checkbox" | "radio";
  /** What the bake list calls a loaf without this option ticked, e.g. "Boule". */
  offLabel?: string;
};

export type MenuProduct = {
  slug: string;
  name: string;
  description: string;
  basePriceCents: number;
  /** Lowercase allergen names, or null while unconfirmed. */
  allergens: string[] | null;
  /** Site photo ids (src/data/images.json). Empty = illustrated placeholder. */
  photos: string[];
  photoIsExample?: boolean;
  photoCaption?: string;
  /** Shown to her in the dashboard only. */
  reviewNote?: string;
  options?: MenuOption[];
};

export type MenuDrop = {
  slug: string;
  title: string;
  /** "Your {basketLabel} basket" */
  basketLabel: string;
  kind: "weekly" | "one_off";
  status: "draft" | "scheduled" | "open" | "closed" | "archived";
  opensAt: string;
  closesAt: string;
  pickupDate: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  paymentMode: "online" | "at_pickup" | "both";
  tipsEnabled: boolean;
  items: { slug: string; maxQty?: number | null; disabledOptions?: string[] }[];
  notes?: string;
};

export const pickupPlace = "Pearl Bakery Farmstand";

export const shopProducts: MenuProduct[] = [
  {
    slug: "sourdough-bread-bowl",
    name: "Sourdough bread bowl",
    description: "Pre cut personal sourdough soup bowl",
    basePriceCents: 600,
    allergens: null, // [CONFIRM: allergens for the sourdough bread bowl]
    photos: ["sourdough-bread-bowl"],
  },
  {
    slug: "organic-sourdough-sandwich-bread",
    name: "Organic sourdough sandwich bread",
    description: "",
    basePriceCents: 1100,
    allergens: ["wheat", "milk"],
    photos: ["loaves-in-coca-cola-crate", "HERO-cinnamon-swirl-loaf-sliced"],
    options: [
      {
        key: "cinnamon-swirl",
        groupLabel: "Extras",
        label: "Cinnamon swirl",
        priceDeltaCents: 100,
        kind: "checkbox",
      },
    ],
  },
  {
    slug: "classic-sourdough",
    name: "Classic Sourdough",
    description: "",
    basePriceCents: 1000,
    allergens: ["wheat"],
    photos: ["HERO-classic-loaf-styled", "HERO-golden-boules-pile"],
    options: [
      {
        key: "loaf-shape",
        groupLabel: "Extras",
        label: "Loaf shape",
        helpText: "Baked in a loaf shape vs. traditional boule shape",
        priceDeltaCents: 0,
        kind: "checkbox",
        offLabel: "Boule",
      },
    ],
  },
  {
    slug: "rosemary-garlic-parmesan-sourdough",
    name: "Rosemary Garlic Parmesan Sourdough",
    description: "",
    basePriceCents: 1200,
    allergens: null, // [CONFIRM: allergens for Rosemary Garlic Parmesan Sourdough]
    photos: ["HERO-rosemary-loaf-styled"],
  },
  {
    slug: "sourdough-dinner-rolls-dozen",
    name: "Sourdough dinner rolls (dozen)",
    description: "",
    basePriceCents: 1800,
    allergens: null, // [CONFIRM: allergens for sourdough dinner rolls]
    // Her listing photo was "not my photo"; this is her own photo of her dinner rolls from the site.
    photos: ["pearl-bags-dinner-rolls"], // [CONFIRM: OK to use her own bagged dinner rolls photo here]
    reviewNote:
      "Your old listing used an example photo. This is your own dinner rolls photo from the website.",
  },
  {
    slug: "brown-butter-chocolate-chip-cookies",
    name: "Brown butter chocolate chip cookies",
    description: "One dozen",
    basePriceCents: 3000,
    allergens: null, // [CONFIRM: allergens for brown butter chocolate chip cookies]
    photos: ["cookie-boxes"],
  },
  {
    slug: "hot-chocolate-cake",
    name: "Hot chocolate cake",
    description: "8 inch, rich chocolate 3 layer cake with marshmallow and chocolate buttercream frosting",
    basePriceCents: 6000,
    allergens: null, // [CONFIRM: allergens for the hot chocolate cake]
    photos: [], // her listing photo was an example, not hers: placeholder until she uploads one
    reviewNote: "Upload a photo of your own hot chocolate cake. Your old listing photo was an example.",
  },
  {
    slug: "gingerbread-cake",
    name: "Gingerbread cake",
    description: "8 inch, 3 layer gingerbread cake with mascarpone and cream cheese buttercream frosting",
    basePriceCents: 6000,
    allergens: null, // [CONFIRM: allergens for the gingerbread cake]
    photos: ["gingerbread-cake"], // [CONFIRM: the gingerbread cake photo on her listing is her own]
  },
  {
    slug: "italian-herbs-and-cheeses",
    name: "Italian herbs and cheeses",
    description: "Italian herbs, Parmesan cheese, colby jack cheese",
    basePriceCents: 1200,
    allergens: null, // [CONFIRM: allergens for Italian herbs and cheeses]
    photos: ["italian-herbs-cheeses-sourdough"],
  },
  {
    slug: "small-cookie-box",
    name: "Small cookie box",
    // [CONFIRM: spelling "hot coco"] kept exactly as she wrote it
    description:
      "18 cookies total, 2 to 3 of each: mini oatmeal cream pies, maple cinnamon, gingerbread latte cookies, hot coco thumbprints, red velvet cookie, snickerdoodle blondie, Christmas crack cookies",
    basePriceCents: 4800,
    allergens: null, // [CONFIRM: allergens for the small cookie box]
    photos: ["christmas-cookie-box-small-2025"],
    photoCaption: "Last year's box",
  },
  {
    slug: "large-cookie-box",
    name: "Large cookie box",
    description:
      "36 cookies total, 4 to 5 of each: mini oatmeal cream pies, maple cinnamon, gingerbread latte, hot coco thumbprints, red velvet cookie, snickerdoodle blondie, Christmas crack cookie, almond croissant cookies",
    basePriceCents: 8500,
    allergens: null, // [CONFIRM: allergens for the large cookie box]
    photos: ["christmas-cookie-box-large-2025"],
    photoCaption: "Last year's box",
  },
  {
    slug: "large-brunch-box",
    name: "Large brunch box",
    description:
      "2 gingerbread scones, 2 espresso chocolate chip scones, 2 jumbo cinnamon rolls, 2 butter pecan sticky buns, 2 blueberry coffee cakes, 2 almond croissant buns, 2 brown sugar pop tarts, candied pecans, fresh berries for garnish",
    basePriceCents: 7500,
    allergens: ["wheat", "milk", "eggs", "tree nuts", "peanuts"],
    photos: ["christmas-brunch-box-large-2025"],
    photoCaption: "Last year's box",
  },
  {
    slug: "small-brunch-box",
    name: "Small brunch box",
    description:
      "1 gingerbread scone, 1 espresso dark chocolate chip scone, 1 jumbo cinnamon roll, 1 butter pecan sticky bun, blueberry coffee cake, 1 almond croissant bun, candied pecans, fresh berries for garnish",
    basePriceCents: 3500,
    allergens: null, // [CONFIRM: allergens for the small brunch box]
    photos: ["christmas-brunch-box-small-2025"],
    photoCaption: "Last year's box",
  },
  {
    slug: "ten-inch-cookie-cake",
    name: "10 inch cookie cake",
    description: "Decorated with festive buttercream",
    basePriceCents: 3000,
    allergens: null, // [CONFIRM: allergens for the 10 inch cookie cake]
    photos: [], // her listing photo was an example, not hers: placeholder until she uploads one
    reviewNote: "Upload a photo of your own cookie cake. Your old listing photo was an example.",
  },
  {
    slug: "six-jumbo-cinnamon-rolls",
    name: "6 Jumbo cinnamon rolls",
    description: "",
    basePriceCents: 3000,
    allergens: null, // [CONFIRM: allergens for the jumbo cinnamon rolls]
    photos: ["cinnamon-rolls-sprinkles-tray"],
  },
];

/** The weekly Wednesday drop: the template the dashboard uses to make each new week. */
export const wednesdayTemplate = {
  slug: "wednesday",
  title: "Wednesday pre-order",
  basketLabel: "Wednesday",
  /** 0 = Sunday … 6 = Saturday, Eastern time. */
  pickupWeekday: 3,
  pickupWindowStart: "07:00",
  pickupWindowEnd: "19:00",
  closeWeekday: 1,
  closeTime: "23:59:59",
  // [CONFIRM: when each week's Wednesday pre-order opens] Default: as soon as the previous week closes.
  openWeekday: 2,
  openTime: "00:00:00",
  paymentMode: "online" as const, // [CONFIRM: online payment, pay at pickup, or both]
  tipsEnabled: true, // [CONFIRM: does she want tips on]
  items: ["sourdough-bread-bowl", "organic-sourdough-sandwich-bread", "classic-sourdough"],
};

export const shopDrops: MenuDrop[] = [
  {
    slug: "wednesday-2026-12-09",
    title: "Wednesday pre-order",
    basketLabel: "Wednesday",
    kind: "weekly",
    status: "open",
    opensAt: "2026-12-01T00:00:00-05:00",
    closesAt: "2026-12-07T23:59:59-05:00",
    pickupDate: "2026-12-09",
    pickupWindowStart: "07:00",
    pickupWindowEnd: "19:00",
    paymentMode: "online",
    tipsEnabled: true,
    items: [
      { slug: "sourdough-bread-bowl" },
      { slug: "organic-sourdough-sandwich-bread" },
      { slug: "classic-sourdough" },
    ],
  },
  {
    slug: "christmas-eve-2026",
    title: "Christmas Eve pre order pick up",
    basketLabel: "Christmas Eve",
    kind: "one_off",
    // Seeded as a draft: these orders are already being taken on her old page until Dec 20.
    status: "draft",
    opensAt: "2026-12-01T00:00:00-05:00",
    closesAt: "2026-12-20T23:59:59-05:00",
    pickupDate: "2026-12-24",
    pickupWindowStart: null, // [CONFIRM: Christmas Eve pickup hours]
    pickupWindowEnd: null,
    paymentMode: "online",
    tipsEnabled: true,
    items: [
      { slug: "classic-sourdough", disabledOptions: ["loaf-shape"] },
      { slug: "rosemary-garlic-parmesan-sourdough" },
      { slug: "sourdough-dinner-rolls-dozen" },
      { slug: "brown-butter-chocolate-chip-cookies" },
      { slug: "hot-chocolate-cake" },
      { slug: "gingerbread-cake" },
      { slug: "italian-herbs-and-cheeses" },
      { slug: "small-cookie-box" },
      { slug: "large-cookie-box" },
      { slug: "large-brunch-box" },
      { slug: "small-brunch-box" },
      { slug: "ten-inch-cookie-cake" },
      { slug: "six-jumbo-cinnamon-rolls" },
    ],
  },
];

/** Allergen chips offered in the dashboard. */
export const allergenChoices = ["wheat", "milk", "eggs", "tree nuts", "peanuts", "soy", "sesame"] as const;
