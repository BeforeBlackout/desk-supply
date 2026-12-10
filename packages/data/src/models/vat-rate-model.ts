import type { DeliveryCountry, RateRefreshOutcome } from "@prisma/client";

export class VatRateModel {
  country: DeliveryCountry;
  vatRatePercent: number;
  fetchedAt: Date;
  lastAttemptAt: Date;
  lastOutcome: RateRefreshOutcome;
  lastError: string | null;

  constructor(fields: {
    country: DeliveryCountry;
    vatRatePercent: number;
    fetchedAt: Date;
    lastAttemptAt: Date;
    lastOutcome: RateRefreshOutcome;
    lastError: string | null;
  }) {
    this.country = fields.country;
    this.vatRatePercent = fields.vatRatePercent;
    this.fetchedAt = fields.fetchedAt;
    this.lastAttemptAt = fields.lastAttemptAt;
    this.lastOutcome = fields.lastOutcome;
    this.lastError = fields.lastError;
  }
}
