import type { OrderCurrency, RateRefreshOutcome } from "@prisma/client";

interface FxQuoteFields {
  id: string;
  base: OrderCurrency;
  quote: OrderCurrency;
  rate: string;
  fetchedAt: Date;
  lastAttemptAt: Date;
  lastOutcome: RateRefreshOutcome;
  lastError: string | null;
}

export class FxQuoteModel {
  constructor(fields: FxQuoteFields) {
    Object.assign(this, fields);
  }
}

export interface FxQuoteModel extends FxQuoteFields {}
