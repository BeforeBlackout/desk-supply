import { formatPrice, type CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import { couponFit } from "@/lib/coupon-fit";
import type { ShopCustomer, ShopQuote } from "@/lib/order-record";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CHECKOUT_FIELD_CLASS =
  "w-full rounded-[7px] border bg-white px-3 py-2.25 text-sm leading-5.25 text-[#192432] outline-none transition placeholder:text-[#526173] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20";

export function emailError(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "Enter an email address.";
  if (!emailPattern.test(trimmed)) return "Enter an email address like name@domain.com.";
  return null;
}

export function formatDiscount(amount: number, currency: CurrencyCode) {
  if (amount === 0) return formatPrice(0, currency);
  return `−${formatPrice(amount, currency)}`;
}

export type CheckoutSummaryLine = {
  productId: string;
  name: string | null;
  quantity: number;
  amountMinor: number | null;
};

export function buildCheckoutSummaryLines(
  quote: ShopQuote | null,
  lines: { productId: string; quantity: number }[],
  products: CatalogRecord[],
): CheckoutSummaryLine[] {
  if (quote) {
    return quote.lines.map((line) => ({
      productId: line.productId,
      name: line.productName,
      quantity: line.quantity,
      amountMinor: line.unitNetMinor * line.quantity,
    }));
  }
  return lines.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    return {
      productId: line.productId,
      name: product?.name ?? null,
      quantity: line.quantity,
      amountMinor: product ? product.unitNetMinor * line.quantity : null,
    };
  });
}

export function checkoutSummaryPending(
  quote: ShopQuote | null,
  lines: { productId: string }[],
  summaryLines: CheckoutSummaryLine[],
) {
  return !quote && lines.length > 0 && summaryLines.every((line) => line.name == null);
}

export function formatCheckoutSubtotal(
  summaryLines: CheckoutSummaryLine[],
  currency: CurrencyCode,
) {
  if (!summaryLines.every((line) => line.amountMinor != null)) return "Unavailable";
  const total =
    summaryLines.reduce((sum, line) => sum + (line.amountMinor ?? 0), 0) / 100;
  return formatPrice(total, currency);
}

export type CouponApplyResult =
  | { ok: true; code: string }
  | { ok: false; message: string };

export function validateCouponApply(input: {
  draft: string;
  shopper: ShopCustomer | null;
  applied: string[];
  lines: { productId: string }[];
  products: CatalogRecord[];
  catalogError: string | null;
}): CouponApplyResult {
  const code = input.draft.trim();
  if (!code) return { ok: false, message: "Enter a coupon code." };
  if (!input.shopper) {
    return { ok: false, message: "Enter an email that matches one customer." };
  }
  if (input.applied.includes(code)) {
    return { ok: false, message: "This coupon is already applied." };
  }
  const coupon = input.shopper.coupons.find((item) => item.code === code);
  if (!coupon) return { ok: false, message: "This coupon isn't valid." };
  if (coupon.expired) return { ok: false, message: "This coupon has expired." };
  const fit = couponFit(coupon.category, input.lines, input.products);
  if (fit === "loading") {
    return { ok: false, message: input.catalogError ?? "Loading products." };
  }
  if (fit === "none") {
    return {
      ok: false,
      message: "This coupon doesn't apply to any item in this order.",
    };
  }
  return { ok: true, code: coupon.code };
}

export function pruneAppliedCoupons(
  applied: string[],
  shopper: ShopCustomer,
  lines: { productId: string }[],
  products: CatalogRecord[],
): { kept: string[]; dropped: string[] } {
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const code of applied) {
    const coupon = shopper.coupons.find((item) => item.code === code);
    const fit = coupon
      ? couponFit(coupon.category, lines, products)
      : "none";
    if (fit === "match") kept.push(code);
    else dropped.push(code);
  }
  return { kept, dropped };
}
