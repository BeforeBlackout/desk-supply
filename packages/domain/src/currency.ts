import type { OrderCurrencyCode } from './ports/rates.js';

export type MinorPrices = {
  gbpMinor: number | null;
  eurMinor: number | null;
};

export function otherCurrency(currency: OrderCurrencyCode): OrderCurrencyCode {
  return currency === 'GBP' ? 'EUR' : 'GBP';
}

export function minorFor(prices: MinorPrices, currency: OrderCurrencyCode): number | null {
  return currency === 'GBP' ? prices.gbpMinor : prices.eurMinor;
}
