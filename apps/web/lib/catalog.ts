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

type ProductArt = {
  art: string;
  artWidth: number;
  artHeight: number;
  thumb?: string;
  thumbWidth?: number;
  thumbHeight?: number;
  artBackground: string;
};

function art(path: string, artBackground: string, thumb?: string): ProductArt {
  return {
    art: path,
    artWidth: 220,
    artHeight: 120,
    ...(thumb
      ? { thumb, thumbWidth: 50, thumbHeight: 27 }
      : {}),
    artBackground,
  };
}

const FALLBACK_ART_BACKGROUND = "#f4f7fb";

const productArt: Record<string, ProductArt> = {
  keyboard: art("/desk-supply/keyboard.svg", "#e7eefc", "/desk-supply/keyboard-sm.svg"),
  mouse: art("/desk-supply/mouse.svg", "#e7f1ec", "/desk-supply/mouse-sm.svg"),
  headset: art("/desk-supply/headset.svg", "#f0eaf6"),
  stand: art("/desk-supply/stand.svg", "#f5ecdf"),
  hub: art("/desk-supply/hub.svg", "#e5eff4"),
  mat: art("/desk-supply/mat.svg", "#f0ece9"),
  "gbp-lamp": art("/desk-supply/lamp.svg", "#f6f1d8"),
  "eur-cable": art("/desk-supply/cable.svg", "#e8eef6"),
  unpriced: art("/desk-supply/unpriced.svg", "#f0f3f6"),
  "oversell-clip": art("/desk-supply/oversell-clip.svg", "#e8eef4"),
  "sold-out-chair": art("/desk-supply/sold-out-chair.svg", "#f5ecdf"),
  "last-unit": art("/desk-supply/last-unit.svg", "#e9eef8"),
  "task-lamp": art("/desk-supply/task-lamp.svg", "#f6f1d8"),
  "monitor-light": art("/desk-supply/monitor-light.svg", "#eef1f5"),
  "bulb-pack": art("/desk-supply/bulb-pack.svg", "#f7f0dc"),
  "floor-uplight": art("/desk-supply/floor-uplight.svg", "#f3ebe0"),
  "clip-lamp": art("/desk-supply/clip-lamp.svg", "#f5eedc"),
  "night-light": art("/desk-supply/night-light.svg", "#f1ecf7"),
  "led-strip": art("/desk-supply/led-strip.svg", "#e7f5ef"),
  "lamp-arm": art("/desk-supply/lamp-arm.svg", "#f5ecd8"),
  "grid-notebook": art("/desk-supply/grid-notebook.svg", "#e8f0f5"),
  "pen-set": art("/desk-supply/pen-set.svg", "#f0ebf6"),
  "sticky-notes": art("/desk-supply/sticky-notes.svg", "#f7f4dc"),
  "binder-clips": art("/desk-supply/binder-clips.svg", "#eef1f4"),
  ruler: art("/desk-supply/ruler.svg", "#f0f3f6"),
  "pencil-cup": art("/desk-supply/pencil-cup.svg", "#f6ebe4"),
  highlighter: art("/desk-supply/highlighter.svg", "#f2f7dc"),
  "index-tabs": art("/desk-supply/index-tabs.svg", "#ebeef7"),
  "envelope-pack": art("/desk-supply/envelope-pack.svg", "#f5ebe3"),
  "stamp-pad": art("/desk-supply/stamp-pad.svg", "#f7ebee"),
  "drawer-unit": art("/desk-supply/drawer-unit.svg", "#f2ebe4"),
  "file-box": art("/desk-supply/file-box.svg", "#e9f1f4"),
  "cable-box": art("/desk-supply/cable-box.svg", "#e6f0f2"),
  "shelf-riser": art("/desk-supply/shelf-riser.svg", "#f3ebe2"),
  pegboard: art("/desk-supply/pegboard.svg", "#f0f3f6"),
  "tray-set": art("/desk-supply/tray-set.svg", "#eef1f6"),
  "bin-small": art("/desk-supply/bin-small.svg", "#e8f4ee"),
  "magazine-file": art("/desk-supply/magazine-file.svg", "#f6ebef"),
  "monitor-arm": art("/desk-supply/monitor-arm.svg", "#e9eef5"),
  footrest: art("/desk-supply/footrest.svg", "#f3ebe2"),
  "chair-mat": art("/desk-supply/chair-mat.svg", "#eef1f4"),
  "side-table": art("/desk-supply/side-table.svg", "#f5ecdf"),
  "wall-shelf": art("/desk-supply/wall-shelf.svg", "#f3ebe2"),
  "coat-hook": art("/desk-supply/coat-hook.svg", "#eef1f4"),
  "plant-stand": art("/desk-supply/plant-stand.svg", "#e8f4e8"),
  bookend: art("/desk-supply/bookend.svg", "#f0ebf6"),
  "wrist-rest": art("/desk-supply/wrist-rest.svg", "#eef1f5"),
  "headphone-stand": art("/desk-supply/headphone-stand.svg", "#e9eef8"),
  webcam: art("/desk-supply/webcam.svg", "#e4eef4"),
  speaker: art("/desk-supply/speaker.svg", "#eeeff3"),
  numpad: art("/desk-supply/numpad.svg", "#e6eef6"),
  "card-reader": art("/desk-supply/card-reader.svg", "#e8f0f5"),
  "power-strip": art("/desk-supply/power-strip.svg", "#e9eef1"),
  "ethernet-adapter": art("/desk-supply/ethernet-adapter.svg", "#e4f0f4"),
};

export function artFor(id: string) {
  const entry = productArt[id];
  return {
    art: entry?.art,
    artWidth: entry?.artWidth,
    artHeight: entry?.artHeight,
    thumb: entry?.thumb,
    thumbWidth: entry?.thumbWidth,
    thumbHeight: entry?.thumbHeight,
    artBackground: entry?.artBackground ?? FALLBACK_ART_BACKGROUND,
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
    ...productArt.keyboard,
  },
  {
    id: "mouse",
    name: "Wireless mouse",
    category: "Mice",
    gbpMinor: 2400,
    eurMinor: 2800,
    ...productArt.mouse,
  },
  {
    id: "headset",
    name: "Studio headset",
    category: "Audio",
    gbpMinor: 6400,
    eurMinor: 7500,
    ...productArt.headset,
  },
  {
    id: "stand",
    name: "Laptop stand",
    category: "Desk accessories",
    gbpMinor: 3200,
    eurMinor: 3800,
    ...productArt.stand,
  },
  {
    id: "hub",
    name: "USB-C hub",
    category: "Connectivity",
    gbpMinor: 3600,
    eurMinor: 4200,
    ...productArt.hub,
  },
  {
    id: "mat",
    name: "Felt desk mat",
    category: "Desk accessories",
    gbpMinor: 1800,
    eurMinor: 2100,
    ...productArt.mat,
  },
  {
    id: "gbp-lamp",
    name: "Desk lamp",
    category: "Desk accessories",
    gbpMinor: 2200,
    ...productArt["gbp-lamp"],
  },
  {
    id: "eur-cable",
    name: "Charging cable",
    category: "Connectivity",
    eurMinor: 1500,
    ...productArt["eur-cable"],
  },
];

export const cartProducts = products.filter(
  (product) => product.id === "keyboard" || product.id === "mouse",
);
