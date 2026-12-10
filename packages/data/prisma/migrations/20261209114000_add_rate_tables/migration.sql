-- CreateEnum
CREATE TYPE "RateRefreshOutcome" AS ENUM ('ok', 'rate_limited', 'down');

-- CreateTable
CREATE TABLE "FxQuote" (
    "id" TEXT NOT NULL,
    "base" "OrderCurrency" NOT NULL,
    "quote" "OrderCurrency" NOT NULL,
    "rate" DECIMAL(20,10) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "lastAttemptAt" TIMESTAMP(3) NOT NULL,
    "lastOutcome" "RateRefreshOutcome" NOT NULL,
    "lastError" TEXT,

    CONSTRAINT "FxQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VatRate" (
    "country" "DeliveryCountry" NOT NULL,
    "vatRatePercent" INTEGER NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "lastAttemptAt" TIMESTAMP(3) NOT NULL,
    "lastOutcome" "RateRefreshOutcome" NOT NULL,
    "lastError" TEXT,

    CONSTRAINT "VatRate_pkey" PRIMARY KEY ("country")
);

-- CreateIndex
CREATE UNIQUE INDEX "FxQuote_base_quote_key" ON "FxQuote"("base", "quote");
