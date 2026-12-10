export type CurrencyCode = "GBP" | "EUR";

export const currencies: CurrencyCode[] = ["GBP", "EUR"];

const EUR_PER_GBP_NUMERATOR = 117;
const EUR_PER_GBP_DENOMINATOR = 100;

export type Product = {
  id: string;
  name: string;
  category: string;
  gbpMinor?: number;
  eurMinor?: number;
  art?: string;
  artWidth?: number;
  artHeight?: number;
  thumb?: string;
  thumbWidth?: number;
  thumbHeight?: number;
  artBackground: string;
};

export type UnitPrice = {
  minor: number;
  convertedFrom: CurrencyCode | null;
};

function roundHalfAwayFromZero(value: number) {
  return Math.sign(value) * Math.round(Math.abs(value));
}

export function priceInCurrency(product: Product, currency: CurrencyCode): UnitPrice | null {
  const native = currency === "GBP" ? product.gbpMinor : product.eurMinor;
  if (native != null) return { minor: native, convertedFrom: null };

  const other: CurrencyCode = currency === "GBP" ? "EUR" : "GBP";
  const source = other === "GBP" ? product.gbpMinor : product.eurMinor;
  if (source == null) return null;

  const scaled =
    currency === "EUR"
      ? (source * EUR_PER_GBP_NUMERATOR) / EUR_PER_GBP_DENOMINATOR
      : (source * EUR_PER_GBP_DENOMINATOR) / EUR_PER_GBP_NUMERATOR;

  return { minor: roundHalfAwayFromZero(scaled), convertedFrom: other };
}

export function unitAmount(product: Product, currency: CurrencyCode) {
  const priced = priceInCurrency(product, currency);
  if (!priced) return null;
  return priced.minor / 100;
}

const FALLBACK_ART_BACKGROUND = "#f4f7fb";

export function artFor(id: string) {
  const product = products.find((item) => item.id === id);
  return {
    art: product?.art,
    artWidth: product?.artWidth,
    artHeight: product?.artHeight,
    thumb: product?.thumb,
    thumbWidth: product?.thumbWidth,
    thumbHeight: product?.thumbHeight,
    artBackground: product?.artBackground ?? FALLBACK_ART_BACKGROUND,
  };
}

export function formatPrice(amount: number, currency: CurrencyCode) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export const products: Product[] = [
  {
    id: "keyboard",
    name: "Compact keyboard",
    category: "Keyboards",
    gbpMinor: 4800,
    eurMinor: 5600,
    art: "/desk-supply/keyboard.svg",
    artWidth: 220,
    artHeight: 120,
    thumb: "/desk-supply/keyboard-sm.svg",
    thumbWidth: 50,
    thumbHeight: 27,
    artBackground: "#e7eefc",
  },
  {
    id: "mouse",
    name: "Wireless mouse",
    category: "Mice",
    gbpMinor: 2400,
    eurMinor: 2800,
    art: "/desk-supply/mouse.svg",
    artWidth: 220,
    artHeight: 120,
    thumb: "/desk-supply/mouse-sm.svg",
    thumbWidth: 50,
    thumbHeight: 27,
    artBackground: "#e7f1ec",
  },
  {
    id: "headset",
    name: "Studio headset",
    category: "Audio",
    gbpMinor: 6400,
    eurMinor: 7500,
    art: "/desk-supply/headset.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#f0eaf6",
  },
  {
    id: "stand",
    name: "Laptop stand",
    category: "Desk accessories",
    gbpMinor: 3200,
    eurMinor: 3800,
    art: "/desk-supply/stand.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#f5ecdf",
  },
  {
    id: "hub",
    name: "USB-C hub",
    category: "Connectivity",
    gbpMinor: 3600,
    eurMinor: 4200,
    art: "/desk-supply/hub.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#e5eff4",
  },
  {
    id: "mat",
    name: "Felt desk mat",
    category: "Desk accessories",
    gbpMinor: 1800,
    eurMinor: 2100,
    art: "/desk-supply/mat.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#f0ece9",
  },
  {
    id: "gbp-lamp",
    name: "Desk lamp",
    category: "Desk accessories",
    gbpMinor: 2200,
    art: "/desk-supply/lamp.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#f6f1d8",
  },
  {
    id: "eur-cable",
    name: "Charging cable",
    category: "Connectivity",
    eurMinor: 1500,
    art: "/desk-supply/cable.svg",
    artWidth: 220,
    artHeight: 120,
    artBackground: "#e8eef6",
  },
];

export const cartProducts = products.filter(
  (product) => product.id === "keyboard" || product.id === "mouse",
);
