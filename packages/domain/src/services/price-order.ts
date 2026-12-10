import { convertMinor, percentOf } from '../money.js';
import type { ProductCategoryCode } from '../ports/catalog.js';
import type {
  AppliedCoupon,
  CustomerRecord,
  OrderableProduct,
  OrderFailure,
  PricedLine,
  PricedOrder,
  RequestedLine,
} from '../ports/orders.js';
import type { OrderCurrencyCode } from '../ports/rates.js';

export type PreparedOrder = PricedOrder & { customer: CustomerRecord };

function fail(code: OrderFailure['code'], message: string): OrderFailure {
  return { ok: false, code, message };
}

function otherCurrency(currency: OrderCurrencyCode): OrderCurrencyCode {
  return currency === 'GBP' ? 'EUR' : 'GBP';
}

function nativeMinor(product: OrderableProduct, currency: OrderCurrencyCode): number | null {
  return currency === 'GBP' ? product.gbpMinor : product.eurMinor;
}

function sourceMinor(product: OrderableProduct, currency: OrderCurrencyCode): number | null {
  return currency === 'GBP' ? product.eurMinor : product.gbpMinor;
}

function couponMatches(category: ProductCategoryCode | null, lineCategory: ProductCategoryCode | null): boolean {
  if (category == null) return true;
  return lineCategory === category;
}

export function inspectLines(input: {
  lines: RequestedLine[];
  customer: CustomerRecord;
  products: OrderableProduct[];
}): OrderFailure | { needsRate: boolean } {
  const byId = new Map(input.products.map((product) => [product.id, product]));
  for (const line of input.lines) {
    if (!byId.has(line.productId)) {
      return fail('product_not_found', `Product ${line.productId} was not found.`);
    }
  }
  const currency = input.customer.orderCurrency;
  for (const line of input.lines) {
    const product = byId.get(line.productId);
    if (!product) continue;
    if (nativeMinor(product, currency) == null && sourceMinor(product, currency) == null) {
      return fail('product_not_priced', `Product ${product.id} has no price.`);
    }
  }
  const needsRate = input.lines.some((line) => {
    const product = byId.get(line.productId);
    return product != null && nativeMinor(product, currency) == null;
  });
  return { needsRate };
}

export function buildPlan(input: {
  lines: RequestedLine[];
  couponCodes: string[];
  customer: CustomerRecord;
  products: OrderableProduct[];
  vatPercent: number | null;
  fxRate: string | null;
}): { ok: true; value: PreparedOrder } | OrderFailure {
  const inspected = inspectLines(input);
  if ('code' in inspected) return inspected;
  if (input.vatPercent == null) {
    return fail('rates_unavailable', `VAT for ${input.customer.deliveryCountry} is not stored.`);
  }
  const currency = input.customer.orderCurrency;
  const base = otherCurrency(currency);
  const pair = `${base}→${currency}`;
  if (inspected.needsRate && input.fxRate == null) {
    return fail('rates_unavailable', `FX quote ${pair} is not stored.`);
  }

  const byId = new Map(input.products.map((product) => [product.id, product]));
  const working = input.lines.map((line, position) => {
    const product = byId.get(line.productId);
    if (!product) {
      throw new Error(`Product ${line.productId} was not found.`);
    }
    const native = nativeMinor(product, currency);
    const converted = native == null;
    const source = sourceMinor(product, currency);
    const unitNetMinor = native ?? convertMinor(source ?? 0, input.fxRate ?? '', pair);
    return {
      position,
      productId: product.id,
      productName: product.name,
      category: product.category,
      quantity: line.quantity,
      unitNetMinor,
      converted,
      remaining: unitNetMinor * line.quantity,
      discountMinor: 0,
      allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
      inStock: product.inStock,
    };
  });

  const seen = new Set<string>();
  const applied: AppliedCoupon[] = [];
  for (const code of input.couponCodes) {
    if (seen.has(code)) return fail('coupon_invalid', `Coupon ${code} is already applied.`);
    seen.add(code);
    const coupon = input.customer.coupons.find((item) => item.code === code);
    if (!coupon) return fail('coupon_invalid', `Coupon ${code} isn't valid.`);
    if (coupon.expired) return fail('coupon_invalid', `Coupon ${code} has expired.`);
    const matches = working.filter((line) => couponMatches(coupon.category, line.category));
    if (matches.length === 0) {
      return fail('coupon_invalid', `Coupon ${code} doesn't apply to any item in this order.`);
    }
    for (const line of matches) {
      const discount = percentOf(line.remaining, coupon.discountPercentage);
      line.remaining -= discount;
      line.discountMinor += discount;
    }
    applied.push({
      code: coupon.code,
      discountPercentage: coupon.discountPercentage,
      category: coupon.category,
    });
  }

  for (const line of working) {
    if (!line.allowSellingWhenOutOfStock && line.inStock < line.quantity) {
      return fail('insufficient_stock', `Not enough stock for ${line.productName}.`);
    }
  }

  const lines: PricedLine[] = working.map((line) => {
    const vatMinor = percentOf(line.remaining, input.vatPercent ?? 0);
    return {
      position: line.position,
      productId: line.productId,
      productName: line.productName,
      category: line.category,
      quantity: line.quantity,
      unitNetMinor: line.unitNetMinor,
      discountMinor: line.discountMinor,
      vatMinor,
      lineTotalMinor: line.remaining + vatMinor,
      converted: line.converted,
    };
  });

  return {
    ok: true,
    value: {
      customer: input.customer,
      currency,
      deliveryCountry: input.customer.deliveryCountry,
      fxRate: lines.some((line) => line.converted) ? input.fxRate : null,
      vatRatePercent: input.vatPercent,
      coupons: applied,
      discountTotalMinor: lines.reduce((sum, line) => sum + line.discountMinor, 0),
      vatTotalMinor: lines.reduce((sum, line) => sum + line.vatMinor, 0),
      totalPayableMinor: lines.reduce((sum, line) => sum + line.lineTotalMinor, 0),
      lines,
    },
  };
}
