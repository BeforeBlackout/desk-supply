import type { DeliveryCountry, RateRefreshOutcome } from "@prisma/client";

interface VatRateFields {
  country: DeliveryCountry;
  vatRatePercent: number;
  fetchedAt: Date;
  lastAttemptAt: Date;
  lastOutcome: RateRefreshOutcome;
  lastError: string | null;
}

export class VatRateModel {
  constructor(fields: VatRateFields) {
    Object.assign(this, fields);
  }
}

export interface VatRateModel extends VatRateFields {}
