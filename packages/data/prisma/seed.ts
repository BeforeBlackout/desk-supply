import { PrismaClient, type ProductCategory } from "@prisma/client";

const prisma = new PrismaClient();

type CouponSeed = {
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategory | null;
};

type CustomerSeed = {
  id: string;
  name: string;
  email: string;
  deliveryCountry: "GB" | "IE";
  orderCurrency: "GBP" | "EUR";
  completedOrdersCount: number;
  abandonedOrdersCount: number;
  coupons: CouponSeed[];
};

/** Shared play set for Ada, a@, and b@. Keep FURN10 / ALL15 / GONE20 for e2e. */
const playCoupons: CouponSeed[] = [
  { code: "FURN10", expired: false, discountPercentage: 10, category: "furniture" },
  { code: "FURN20", expired: false, discountPercentage: 20, category: "furniture" },
  { code: "FURN5", expired: false, discountPercentage: 5, category: "furniture" },
  { code: "ELEC10", expired: false, discountPercentage: 10, category: "electronics" },
  { code: "ELEC15", expired: false, discountPercentage: 15, category: "electronics" },
  { code: "ELEC25", expired: false, discountPercentage: 25, category: "electronics" },
  { code: "LIGHT10", expired: false, discountPercentage: 10, category: "lighting" },
  { code: "LIGHT20", expired: false, discountPercentage: 20, category: "lighting" },
  { code: "STAT10", expired: false, discountPercentage: 10, category: "stationery" },
  { code: "STAT15", expired: false, discountPercentage: 15, category: "stationery" },
  { code: "STORE5", expired: false, discountPercentage: 5, category: "storage" },
  { code: "STORE15", expired: false, discountPercentage: 15, category: "storage" },
  { code: "ALL5", expired: false, discountPercentage: 5, category: null },
  { code: "ALL15", expired: false, discountPercentage: 15, category: null },
  { code: "ALL25", expired: false, discountPercentage: 25, category: null },
  { code: "GONE20", expired: true, discountPercentage: 20, category: "electronics" },
  { code: "GONEFURN", expired: true, discountPercentage: 30, category: "furniture" },
  { code: "GONELIGHT", expired: true, discountPercentage: 40, category: "lighting" },
  { code: "GONEALL", expired: true, discountPercentage: 50, category: null },
];

const customers: CustomerSeed[] = [
  {
    id: "cust-gb",
    name: "GB shopper",
    email: "ada@example.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: playCoupons,
  },
  {
    id: "cust-a",
    name: "Shopper A",
    email: "a@gmail.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: playCoupons,
  },
  {
    id: "cust-b",
    name: "Shopper B",
    email: "b@gmail.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: playCoupons,
  },
  {
    id: "cust-c",
    name: "Shopper C",
    email: "c@gmail.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [],
  },
  {
    id: "cust-ie",
    name: "IE shopper",
    email: "caoimhe@example.com",
    deliveryCountry: "IE",
    orderCurrency: "EUR",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [
      { code: "ELEC5", expired: false, discountPercentage: 5, category: "electronics" },
    ],
  },
  {
    id: "cust-d",
    name: "Shopper D",
    email: "d@gmail.com",
    deliveryCountry: "IE",
    orderCurrency: "EUR",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: playCoupons,
  },
  {
    id: "cust-e",
    name: "Shopper E",
    email: "e@gmail.com",
    deliveryCountry: "IE",
    orderCurrency: "EUR",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: playCoupons,
  },
  {
    id: "cust-dup-a",
    name: "Duplicate shopper A",
    email: "dup@example.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [],
  },
  {
    id: "cust-dup-b",
    name: "Duplicate shopper B",
    email: "dup@example.com",
    deliveryCountry: "IE",
    orderCurrency: "EUR",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [],
  },
];

type ProductSeed = {
  id: string;
  name: string;
  shortDescription: string;
  category: ProductCategory | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  gbpMinor: number | null;
  eurMinor: number | null;
};

function product(
  id: string,
  name: string,
  shortDescription: string,
  category: ProductCategory,
  inStock: number,
  allowSellingWhenOutOfStock: boolean,
  prices: { gbpMinor?: number; eurMinor?: number },
): ProductSeed {
  return {
    id,
    name,
    shortDescription,
    inStock,
    allowSellingWhenOutOfStock,
    category,
    gbpMinor: prices.gbpMinor ?? null,
    eurMinor: prices.eurMinor ?? null,
  };
}

const products: ProductSeed[] = [
  {
    id: "keyboard",
    name: "Compact keyboard",
    shortDescription: "A compact keyboard for a small desk.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 4800,
    eurMinor: 5600,
  },
  {
    id: "mouse",
    name: "Wireless mouse",
    shortDescription: "A wireless mouse for everyday work.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 2400,
    eurMinor: 2800,
  },
  {
    id: "headset",
    name: "Studio headset",
    shortDescription: "A studio headset for calls and music.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 6400,
    eurMinor: 7500,
  },
  {
    id: "stand",
    name: "Laptop stand",
    shortDescription: "A laptop stand that lifts the screen.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 3200,
    eurMinor: 3800,
  },
  {
    id: "hub",
    name: "USB-C hub",
    shortDescription: "A USB-C hub for a laptop dock.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 3600,
    eurMinor: 4200,
  },
  {
    id: "mat",
    name: "Felt desk mat",
    shortDescription: "A felt mat for the desktop.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 1800,
    eurMinor: 2100,
  },
  {
    id: "gbp-lamp",
    name: "Desk lamp",
    shortDescription: "A desk lamp priced in pounds only.",
    inStock: 4,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 2200,
    eurMinor: null,
  },
  {
    id: "eur-cable",
    name: "Charging cable",
    shortDescription: "A charging cable priced in euros only.",
    inStock: 4,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: null,
    eurMinor: 1500,
  },
  {
    id: "unpriced",
    name: "Unpriced sample",
    shortDescription: "A sample with no stored price.",
    inStock: 2,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: null,
    eurMinor: null,
  },
  {
    id: "oversell-clip",
    name: "Cable clip",
    shortDescription: "A cable clip that can sell with no stock.",
    inStock: 0,
    allowSellingWhenOutOfStock: true,
    category: null,
    gbpMinor: 500,
    eurMinor: 600,
  },
  {
    id: "sold-out-chair",
    name: "Spare chair",
    shortDescription: "A spare chair with no stock.",
    inStock: 0,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 9000,
    eurMinor: 10500,
  },
  {
    id: "last-unit",
    name: "Last notebook",
    shortDescription: "A notebook with one unit left.",
    inStock: 1,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 1200,
    eurMinor: 1400,
  },
  product("task-lamp", "Adjustable task lamp", "A task lamp with a tilting head.", "lighting", 8, false, { gbpMinor: 3400, eurMinor: 4000 }),
  product("monitor-light", "Monitor light bar", "A light bar that sits on the monitor.", "lighting", 6, false, { gbpMinor: 4200, eurMinor: 4900 }),
  product("bulb-pack", "Warm bulb pack", "A pack of warm bulbs for a desk lamp.", "lighting", 20, false, { gbpMinor: 900, eurMinor: 1100 }),
  product("floor-uplight", "Floor uplight", "A floor uplight priced in pounds only.", "lighting", 0, false, { gbpMinor: 7600 }),
  product("clip-lamp", "Clip-on lamp", "A clip-on lamp for a shelf.", "lighting", 12, false, { gbpMinor: 1600, eurMinor: 1900 }),
  product("night-light", "Desk night light", "A small night light for late work.", "lighting", 9, false, { gbpMinor: 1400, eurMinor: 1600 }),
  product("led-strip", "Under-shelf LED strip", "An LED strip for the shelf underside.", "lighting", 7, false, { gbpMinor: 2100, eurMinor: 2500 }),
  product("lamp-arm", "Lamp swing arm", "A swing arm that holds a lamp.", "lighting", 5, false, { gbpMinor: 2800, eurMinor: 3300 }),
  product("grid-notebook", "Grid notebook", "A grid notebook for notes and sketches.", "stationery", 30, false, { gbpMinor: 800, eurMinor: 950 }),
  product("pen-set", "Fine pen set", "A set of fine pens.", "stationery", 18, false, { gbpMinor: 1200, eurMinor: 1400 }),
  product("sticky-notes", "Sticky note pack", "A pack of sticky notes.", "stationery", 40, false, { gbpMinor: 450, eurMinor: 550 }),
  product("binder-clips", "Binder clip tin", "A tin of binder clips that can sell with no stock. Priced in euros only.", "stationery", 0, true, { eurMinor: 700 }),
  product("ruler", "Steel ruler", "A steel ruler for the desk.", "stationery", 15, false, { gbpMinor: 600, eurMinor: 700 }),
  product("pencil-cup", "Ceramic pencil cup", "A ceramic cup for pens.", "stationery", 11, false, { gbpMinor: 1100, eurMinor: 1300 }),
  product("highlighter", "Highlighter pair", "A pair of highlighters.", "stationery", 22, false, { gbpMinor: 350, eurMinor: 420 }),
  product("index-tabs", "Index tab set", "A set of index tabs.", "stationery", 16, false, { gbpMinor: 500, eurMinor: 600 }),
  product("envelope-pack", "Envelope pack", "A pack of envelopes.", "stationery", 14, false, { gbpMinor: 700, eurMinor: 820 }),
  product("stamp-pad", "Ink stamp pad", "An ink pad for a desk stamp.", "stationery", 8, false, { gbpMinor: 900, eurMinor: 1050 }),
  product("drawer-unit", "Under-desk drawer", "A drawer unit that sits under the desk.", "storage", 4, false, { gbpMinor: 5400, eurMinor: 6300 }),
  product("file-box", "File box", "A box for hanging files.", "storage", 10, false, { gbpMinor: 1600, eurMinor: 1900 }),
  product("cable-box", "Cable box", "A box that hides cables.", "storage", 9, false, { gbpMinor: 1900, eurMinor: 2200 }),
  product("shelf-riser", "Shelf riser", "A riser that stacks a shelf.", "storage", 6, false, { gbpMinor: 2400, eurMinor: 2800 }),
  product("pegboard", "Desk pegboard", "A pegboard for small tools.", "storage", 5, false, { gbpMinor: 3100, eurMinor: 3600 }),
  product("tray-set", "Document tray set", "A set of document trays.", "storage", 7, false, { gbpMinor: 2200, eurMinor: 2600 }),
  product("bin-small", "Small desk bin", "A small bin for the desk.", "storage", 13, false, { gbpMinor: 1300, eurMinor: 1500 }),
  product("magazine-file", "Magazine file", "A file for magazines.", "storage", 14, false, { gbpMinor: 1100, eurMinor: 1300 }),
  product("monitor-arm", "Monitor arm", "An arm that lifts the monitor.", "furniture", 3, false, { gbpMinor: 6800, eurMinor: 7900 }),
  product("footrest", "Footrest", "A footrest for a long sitting day.", "furniture", 6, false, { gbpMinor: 2500, eurMinor: 2900 }),
  product("chair-mat", "Chair mat", "A mat for a desk chair.", "furniture", 5, false, { gbpMinor: 3300, eurMinor: 3900 }),
  product("side-table", "Side table", "A small table beside the desk.", "furniture", 2, false, { gbpMinor: 7200, eurMinor: 8400 }),
  product("wall-shelf", "Wall shelf", "A shelf for the wall above the desk.", "furniture", 4, false, { gbpMinor: 4100, eurMinor: 4800 }),
  product("coat-hook", "Coat hook rail", "A rail of coat hooks.", "furniture", 8, false, { gbpMinor: 1500, eurMinor: 1800 }),
  product("plant-stand", "Plant stand", "A stand for a desk plant.", "furniture", 3, false, { gbpMinor: 2900, eurMinor: 3400 }),
  product("bookend", "Bookend pair", "A pair of bookends.", "furniture", 9, false, { gbpMinor: 1800, eurMinor: 2000 }),
  product("wrist-rest", "Wrist rest", "A rest for the keyboard wrist.", "furniture", 12, false, { gbpMinor: 1400, eurMinor: 1650 }),
  product("headphone-stand", "Headphone stand", "A stand for headphones.", "furniture", 7, false, { gbpMinor: 1800, eurMinor: 2100 }),
  product("webcam", "Webcam", "A webcam for calls.", "electronics", 6, false, { gbpMinor: 5200, eurMinor: 6100 }),
  product("speaker", "Desktop speaker", "A speaker for the desktop.", "electronics", 5, false, { gbpMinor: 4500, eurMinor: 5300 }),
  product("numpad", "Number pad", "A separate number pad.", "electronics", 7, false, { gbpMinor: 2800, eurMinor: 3300 }),
  product("card-reader", "Card reader", "A reader for memory cards.", "electronics", 10, false, { gbpMinor: 1600, eurMinor: 1900 }),
  product("power-strip", "Power strip", "A power strip for the desk.", "electronics", 8, false, { gbpMinor: 2300, eurMinor: 2700 }),
  product("ethernet-adapter", "Ethernet adapter", "An adapter for a wired network.", "electronics", 9, false, { gbpMinor: 1900, eurMinor: 2200 }),
];

async function main() {
  for (const customer of customers) {
    const { coupons, ...fields } = customer;
    await prisma.customer.upsert({
      where: { id: fields.id },
      create: fields,
      update: fields,
    });
    await prisma.discountCoupon.deleteMany({ where: { customerId: fields.id } });
    if (coupons.length > 0) {
      await prisma.discountCoupon.createMany({
        data: coupons.map((coupon) => ({
          customerId: fields.id,
          code: coupon.code,
          expired: coupon.expired,
          discountPercentage: coupon.discountPercentage,
          category: coupon.category,
        })),
      });
    }
  }

  for (const item of products) {
    const { gbpMinor, eurMinor, ...fields } = item;
    await prisma.product.upsert({
      where: { id: fields.id },
      create: fields,
      update: fields,
    });
    await prisma.priceList.upsert({
      where: { productId: fields.id },
      create: { productId: fields.id, gbpMinor, eurMinor },
      update: { gbpMinor, eurMinor },
    });
  }

  const seededAt = new Date();
  const fxQuotes = [
    { id: "fx-gbp-eur", base: "GBP", quote: "EUR", rate: "1.1700000000" },
    { id: "fx-eur-gbp", base: "EUR", quote: "GBP", rate: "0.8547008547" },
  ] as const;
  for (const quote of fxQuotes) {
    const data = {
      base: quote.base,
      quote: quote.quote,
      rate: quote.rate,
      fetchedAt: seededAt,
      lastAttemptAt: seededAt,
      lastOutcome: "ok" as const,
      lastError: null,
    };
    await prisma.fxQuote.upsert({
      where: { id: quote.id },
      create: { id: quote.id, ...data },
      update: data,
    });
  }

  const vatRates = [
    { country: "GB", vatRatePercent: 20 },
    { country: "IE", vatRatePercent: 23 },
  ] as const;
  for (const vat of vatRates) {
    const data = {
      vatRatePercent: vat.vatRatePercent,
      fetchedAt: seededAt,
      lastAttemptAt: seededAt,
      lastOutcome: "ok" as const,
      lastError: null,
    };
    await prisma.vatRate.upsert({
      where: { country: vat.country },
      create: { country: vat.country, ...data },
      update: data,
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
