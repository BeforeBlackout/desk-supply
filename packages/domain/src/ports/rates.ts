export type OrderCurrencyCode = 'GBP' | 'EUR';
export type DeliveryCountryCode = 'GB' | 'IE';
export type RateFailureReason = 'rate_limited' | 'down';

export type FxQuoteResult =
  | { ok: true; base: OrderCurrencyCode; quote: OrderCurrencyCode; rate: string }
  | { ok: false; reason: RateFailureReason };

export type VatRateResult =
  | { ok: true; country: DeliveryCountryCode; vatRatePercent: number }
  | { ok: false; reason: RateFailureReason };

export type FxSource = {
  quote(input: {
    base: OrderCurrencyCode;
    quote: OrderCurrencyCode;
  }): Promise<FxQuoteResult>;
};

export type VatSource = {
  rate(input: { country: DeliveryCountryCode }): Promise<VatRateResult>;
};

export type FxStore = {
  lock(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode }): Promise<void>;
  recordSuccess(input: {
    base: OrderCurrencyCode;
    quote: OrderCurrencyCode;
    rate: string;
    at: Date;
  }): Promise<void>;
  recordFailure(input: {
    base: OrderCurrencyCode;
    quote: OrderCurrencyCode;
    reason: RateFailureReason;
    lastError: string;
    at: Date;
  }): Promise<void>;
};

export type VatStore = {
  lock(input: { country: DeliveryCountryCode }): Promise<void>;
  recordSuccess(input: {
    country: DeliveryCountryCode;
    vatRatePercent: number;
    at: Date;
  }): Promise<void>;
  recordFailure(input: {
    country: DeliveryCountryCode;
    reason: RateFailureReason;
    lastError: string;
    at: Date;
  }): Promise<void>;
};

export type Clock = {
  now(): Promise<Date>;
};
