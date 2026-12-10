import type { ShopCustomer, ShopOrder } from '@/lib/order-record';

export function deferred<T>() {
  let settle!: (value: T) => void;
  const promise = new Promise<T>((accept) => { settle = accept; });
  async function resolve(value: T) {
    settle(value);
    await promise;
  }
  return { promise, resolve };
}

export const customer: ShopCustomer = {
  email: 'ada@example.com',
  name: 'Ada',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  coupons: [{ code: 'ALL10', discountPercentage: 10, category: null, expired: false }],
};

export function shopOrder(overrides: Partial<ShopOrder> = {}): ShopOrder {
  return {
    id: 'ord-1',
    customerEmail: customer.email,
    customerName: customer.name,
    status: 'awaiting_payment',
    paymentStatus: 'pending',
    currency: 'GBP',
    deliveryCountry: 'GB',
    fxRate: null,
    vatRatePercent: 20,
    coupons: [],
    discountTotalMinor: 0,
    vatTotalMinor: 960,
    totalPayableMinor: 5760,
    createdAt: '2026-06-01T12:00:00.000Z',
    expiresAt: '2026-06-01T12:10:00.000Z',
    lines: [{
      position: 0,
      productId: 'keyboard',
      productName: 'Compact keyboard',
      category: 'electronics',
      quantity: 1,
      unitNetMinor: 4800,
      discountMinor: 0,
      vatMinor: 960,
      lineTotalMinor: 5760,
      converted: false,
    }],
    actions: [],
    ...overrides,
  };
}
