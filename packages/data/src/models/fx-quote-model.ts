import type { OrderCurrency, RateRefreshOutcome } from "@prisma/client";

export class FxQuoteModel {
  id: string;
  base: OrderCurrency;
  quote: OrderCurrency;
  rate: string;
  fetchedAt: Date;
  lastAttemptAt: Date;
  lastOutcome: RateRefreshOutcome;
  lastError: string | null;

  constructor(fields: {
    id: string;
    base: OrderCurrency;
    quote: OrderCurrency;
    rate: string;
    fetchedAt: Date;
    lastAttemptAt: Date;
    lastOutcome: RateRefreshOutcome;
    lastError: string | null;
  }) {
    this.id = fields.id;
    this.base = fields.base;
    this.quote = fields.quote;
    this.rate = fields.rate;
    this.fetchedAt = fields.fetchedAt;
    this.lastAttemptAt = fields.lastAttemptAt;
    this.lastOutcome = fields.lastOutcome;
    this.lastError = fields.lastError;
  }
}
