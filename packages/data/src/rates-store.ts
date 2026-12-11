import { Prisma, type PrismaClient } from "@prisma/client";
import { FxQuoteModel } from "./models/fx-quote-model.js";
import { VatRateModel } from "./models/vat-rate-model.js";

type Db = PrismaClient | Prisma.TransactionClient;

type OrderCurrencyCode = "GBP" | "EUR";
type DeliveryCountryCode = "GB" | "IE";
type RateFailureReason = "rate_limited" | "down";

function decimalString(value: { toFixed(digits: number): string }): string {
  return value.toFixed(10);
}

export function createRatesStore(client: Db) {
  return {
    fx: {
      async lock(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode }): Promise<void> {
        await client.$queryRaw`
          SELECT id FROM "FxQuote"
          WHERE base = ${input.base}::"OrderCurrency"
            AND quote = ${input.quote}::"OrderCurrency"
          FOR UPDATE
        `;
      },
      async recordSuccess(input: {
        base: OrderCurrencyCode;
        quote: OrderCurrencyCode;
        rate: string;
        at: Date;
      }): Promise<void> {
        await client.fxQuote.update({
          where: { base_quote: { base: input.base, quote: input.quote } },
          data: {
            rate: input.rate,
            fetchedAt: input.at,
            lastAttemptAt: input.at,
            lastOutcome: "ok",
            lastError: null,
          },
        });
      },
      async recordFailure(input: {
        base: OrderCurrencyCode;
        quote: OrderCurrencyCode;
        reason: RateFailureReason;
        lastError: string;
        at: Date;
      }): Promise<void> {
        await client.fxQuote.update({
          where: { base_quote: { base: input.base, quote: input.quote } },
          data: {
            lastAttemptAt: input.at,
            lastOutcome: input.reason,
            lastError: input.lastError,
          },
        });
      },
    },
    vat: {
      async lock(input: { country: DeliveryCountryCode }): Promise<void> {
        await client.$queryRaw`
          SELECT country FROM "VatRate"
          WHERE country = ${input.country}::"DeliveryCountry"
          FOR UPDATE
        `;
      },
      async recordSuccess(input: {
        country: DeliveryCountryCode;
        vatRatePercent: number;
        at: Date;
      }): Promise<void> {
        await client.vatRate.update({
          where: { country: input.country },
          data: {
            vatRatePercent: input.vatRatePercent,
            fetchedAt: input.at,
            lastAttemptAt: input.at,
            lastOutcome: "ok",
            lastError: null,
          },
        });
      },
      async recordFailure(input: {
        country: DeliveryCountryCode;
        reason: RateFailureReason;
        lastError: string;
        at: Date;
      }): Promise<void> {
        await client.vatRate.update({
          where: { country: input.country },
          data: {
            lastAttemptAt: input.at,
            lastOutcome: input.reason,
            lastError: input.lastError,
          },
        });
      },
    },
    async findFxQuote(base: OrderCurrencyCode, quote: OrderCurrencyCode): Promise<FxQuoteModel | null> {
      const row = await client.fxQuote.findUnique({
        where: { base_quote: { base, quote } },
      });
      if (!row) {
        return null;
      }
      return new FxQuoteModel({
        id: row.id,
        base: row.base,
        quote: row.quote,
        rate: decimalString(row.rate),
        fetchedAt: row.fetchedAt,
        lastAttemptAt: row.lastAttemptAt,
        lastOutcome: row.lastOutcome,
        lastError: row.lastError,
      });
    },
    async findVatRate(country: DeliveryCountryCode): Promise<VatRateModel | null> {
      const row = await client.vatRate.findUnique({ where: { country } });
      if (!row) {
        return null;
      }
      return new VatRateModel({
        country: row.country,
        vatRatePercent: row.vatRatePercent,
        fetchedAt: row.fetchedAt,
        lastAttemptAt: row.lastAttemptAt,
        lastOutcome: row.lastOutcome,
        lastError: row.lastError,
      });
    },
  };
}
