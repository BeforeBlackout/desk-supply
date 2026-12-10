export type ShopCurrency = "GBP" | "EUR";
export type ShopCountry = "GB" | "IE";

export type ShopCoupon = {
  code: string;
  discountPercentage: number;
  category: string | null;
  expired?: boolean;
};

export type ShopLine = {
  position: number;
  productId: string;
  productName: string;
  category: string | null;
  quantity: number;
  unitNetMinor: number;
  discountMinor: number;
  vatMinor: number;
  lineTotalMinor: number;
  converted: boolean;
};

export type ShopOrder = {
  id: string;
  customerEmail: string;
  customerName: string;
  status: "awaiting_payment" | "confirmed" | "refunded";
  paymentStatus: "pending" | "failed" | "paid" | "expired" | "refunded";
  currency: ShopCurrency;
  deliveryCountry: ShopCountry;
  fxRate: string | null;
  vatRatePercent: number;
  coupons: ShopCoupon[];
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  createdAt: string;
  expiresAt: string;
  lines: ShopLine[];
  actions: Array<"pay" | "refund">;
};

export type ShopCustomer = {
  email: string;
  name: string;
  deliveryCountry: ShopCountry;
  orderCurrency: ShopCurrency;
  coupons: Array<ShopCoupon & { expired: boolean }>;
};

export type ShopQuote = {
  currency: ShopCurrency;
  deliveryCountry: ShopCountry;
  fxRate: string | null;
  vatRatePercent: number;
  coupons: ShopCoupon[];
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  lines: ShopLine[];
};

export const countryName: Record<ShopCountry, string> = {
  GB: "United Kingdom",
  IE: "Ireland",
};

export function vatLabel(country: ShopCountry, percent: number) {
  return `VAT (${countryName[country]}, ${percent}%)`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function isCurrency(value: unknown): value is ShopCurrency {
  return value === "GBP" || value === "EUR";
}

function isCountry(value: unknown): value is ShopCountry {
  return value === "GB" || value === "IE";
}

function isCoupon(value: unknown, requireExpired: true): value is ShopCoupon & { expired: boolean };
function isCoupon(value: unknown, requireExpired: false): value is ShopCoupon;
function isCoupon(value: unknown, requireExpired: boolean): value is ShopCoupon & { expired?: boolean } {
  if (!isRecord(value)) return false;
  if (typeof value.code !== "string" || typeof value.discountPercentage !== "number") return false;
  if (value.category !== null && typeof value.category !== "string") return false;
  if (requireExpired && typeof value.expired !== "boolean") return false;
  return true;
}

function isLine(value: unknown): value is ShopLine {
  if (!isRecord(value)) return false;
  return (
    typeof value.position === "number" &&
    typeof value.productId === "string" &&
    typeof value.productName === "string" &&
    (value.category === null || typeof value.category === "string") &&
    typeof value.quantity === "number" &&
    typeof value.unitNetMinor === "number" &&
    typeof value.discountMinor === "number" &&
    typeof value.vatMinor === "number" &&
    typeof value.lineTotalMinor === "number" &&
    typeof value.converted === "boolean"
  );
}

function isMoney(value: unknown): value is Pick<ShopOrder, "currency" | "deliveryCountry" | "vatRatePercent" | "discountTotalMinor" | "vatTotalMinor" | "totalPayableMinor" | "lines" | "coupons"> & { fxRate: string | null } {
  if (!isRecord(value)) return false;
  return (
    isCurrency(value.currency) &&
    isCountry(value.deliveryCountry) &&
    (value.fxRate === null || typeof value.fxRate === "string") &&
    typeof value.vatRatePercent === "number" &&
    typeof value.discountTotalMinor === "number" &&
    typeof value.vatTotalMinor === "number" &&
    typeof value.totalPayableMinor === "number" &&
    Array.isArray(value.coupons) &&
    value.coupons.every((coupon) => isCoupon(coupon, false)) &&
    Array.isArray(value.lines) &&
    value.lines.every(isLine)
  );
}

export function readQuote(value: unknown): ShopQuote | null {
  if (!isMoney(value)) return null;
  return {
    currency: value.currency,
    deliveryCountry: value.deliveryCountry,
    fxRate: value.fxRate,
    vatRatePercent: value.vatRatePercent,
    coupons: value.coupons,
    discountTotalMinor: value.discountTotalMinor,
    vatTotalMinor: value.vatTotalMinor,
    totalPayableMinor: value.totalPayableMinor,
    lines: value.lines,
  };
}

export function readOrder(value: unknown): ShopOrder | null {
  const quote = readQuote(value);
  if (!quote || !isRecord(value)) return null;
  const status = value.status;
  const paymentStatus = value.paymentStatus;
  if (typeof value.id !== "string" || typeof value.customerEmail !== "string" || typeof value.customerName !== "string") {
    return null;
  }
  if (status !== "awaiting_payment" && status !== "confirmed" && status !== "refunded") return null;
  if (
    paymentStatus !== "pending" &&
    paymentStatus !== "failed" &&
    paymentStatus !== "paid" &&
    paymentStatus !== "expired" &&
    paymentStatus !== "refunded"
  ) {
    return null;
  }
  if (typeof value.createdAt !== "string" || typeof value.expiresAt !== "string") return null;
  if (!Number.isFinite(Date.parse(value.createdAt)) || !Number.isFinite(Date.parse(value.expiresAt))) return null;
  if (!Array.isArray(value.actions) || !value.actions.every((action) => action === "pay" || action === "refund")) return null;
  return {
    ...quote,
    id: value.id,
    customerEmail: value.customerEmail,
    customerName: value.customerName,
    status,
    paymentStatus,
    createdAt: value.createdAt,
    expiresAt: value.expiresAt,
    actions: value.actions,
  };
}

export function readCustomer(value: unknown): ShopCustomer | null {
  if (!isRecord(value)) return null;
  if (typeof value.email !== "string" || typeof value.name !== "string") return null;
  if (!isCountry(value.deliveryCountry) || !isCurrency(value.orderCurrency)) return null;
  if (!Array.isArray(value.coupons)) return null;
  const coupons: ShopCustomer["coupons"] = [];
  for (const coupon of value.coupons) {
    if (!isCoupon(coupon, true)) return null;
    coupons.push(coupon);
  }
  return {
    email: value.email,
    name: value.name,
    deliveryCountry: value.deliveryCountry,
    orderCurrency: value.orderCurrency,
    coupons,
  };
}
