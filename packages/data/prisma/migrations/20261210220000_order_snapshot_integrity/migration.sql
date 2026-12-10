-- AlterTable: buyer snapshot columns (nullable until backfill)
ALTER TABLE "Order" ADD COLUMN "customerName" TEXT,
ADD COLUMN "customerEmail" TEXT;

UPDATE "Order" AS o
SET
  "customerName" = c.name,
  "customerEmail" = c.email
FROM "Customer" AS c
WHERE c.id = o."customerId";

ALTER TABLE "Order" ALTER COLUMN "customerName" SET NOT NULL,
ALTER COLUMN "customerEmail" SET NOT NULL;

-- CreateTable
CREATE TABLE "OrderAppliedCoupon" (
    "orderId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "discountPercentage" INTEGER NOT NULL,
    "category" "ProductCategory",

    CONSTRAINT "OrderAppliedCoupon_pkey" PRIMARY KEY ("orderId","position")
);

-- CreateIndex
CREATE INDEX "OrderAppliedCoupon_orderId_idx" ON "OrderAppliedCoupon"("orderId");

-- AddForeignKey
ALTER TABLE "OrderAppliedCoupon" ADD CONSTRAINT "OrderAppliedCoupon_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate appliedCoupons JSON into rows at array index; skip elements that are not { code, discountPercentage, category }
INSERT INTO "OrderAppliedCoupon" ("orderId", "position", "code", "discountPercentage", "category")
SELECT
    o.id,
    (coupon.ord - 1)::integer,
    coupon.elem->>'code',
    trunc((coupon.elem->>'discountPercentage')::numeric)::integer,
    CASE
        WHEN coupon.elem->'category' = 'null'::jsonb THEN NULL
        ELSE (coupon.elem->>'category')::"ProductCategory"
    END
FROM "Order" AS o
CROSS JOIN LATERAL jsonb_array_elements(
    CASE
        WHEN jsonb_typeof(o."appliedCoupons") = 'array' THEN o."appliedCoupons"
        ELSE '[]'::jsonb
    END
) WITH ORDINALITY AS coupon(elem, ord)
WHERE jsonb_typeof(coupon.elem) = 'object'
  AND jsonb_typeof(coupon.elem->'code') = 'string'
  AND jsonb_typeof(coupon.elem->'discountPercentage') = 'number'
  AND (coupon.elem->>'discountPercentage') ~ '^-?[0-9]+(\.0+)?$'
  AND coupon.elem ? 'category'
  AND (
    coupon.elem->'category' = 'null'::jsonb
    OR coupon.elem->>'category' IN ('furniture', 'electronics', 'lighting', 'stationery', 'storage')
  );

-- AlterTable
ALTER TABLE "Order" DROP COLUMN "appliedCoupons";

-- Status pairs on Order
ALTER TABLE "Order" ADD CONSTRAINT "Order_status_payment_pair_check" CHECK (
  (
    status = 'awaiting_payment'::"OrderStatus"
    AND "paymentStatus" IN (
      'pending'::"PaymentStatus",
      'failed'::"PaymentStatus",
      'expired'::"PaymentStatus"
    )
  )
  OR (
    status = 'confirmed'::"OrderStatus"
    AND "paymentStatus" = 'paid'::"PaymentStatus"
  )
  OR (
    status = 'refunded'::"OrderStatus"
    AND "paymentStatus" = 'refunded'::"PaymentStatus"
  )
);

-- Currency pair on Order
ALTER TABLE "Order" ADD CONSTRAINT "Order_country_currency_pair_check" CHECK (
  (
    "deliveryCountry" = 'GB'::"DeliveryCountry"
    AND currency = 'GBP'::"OrderCurrency"
  )
  OR (
    "deliveryCountry" = 'IE'::"DeliveryCountry"
    AND currency = 'EUR'::"OrderCurrency"
  )
);

-- Currency pair on Customer
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_country_currency_pair_check" CHECK (
  (
    "deliveryCountry" = 'GB'::"DeliveryCountry"
    AND "orderCurrency" = 'GBP'::"OrderCurrency"
  )
  OR (
    "deliveryCountry" = 'IE'::"DeliveryCountry"
    AND "orderCurrency" = 'EUR'::"OrderCurrency"
  )
);

-- One successful payment per order
CREATE UNIQUE INDEX "PaymentAttempt_orderId_success_key"
ON "PaymentAttempt" ("orderId")
WHERE outcome = 'success'::"PaymentOutcome";

-- Order amount and VAT bounds
ALTER TABLE "Order" ADD CONSTRAINT "Order_vatRatePercent_bounds_check" CHECK (
  "vatRatePercent" >= 0 AND "vatRatePercent" <= 100
);
ALTER TABLE "Order" ADD CONSTRAINT "Order_discountTotalMinor_nonneg_check" CHECK ("discountTotalMinor" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_vatTotalMinor_nonneg_check" CHECK ("vatTotalMinor" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_totalPayableMinor_nonneg_check" CHECK ("totalPayableMinor" >= 0);

-- OrderLine bounds
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_quantity_positive_check" CHECK (quantity > 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_position_nonneg_check" CHECK (position >= 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_unitNetMinor_nonneg_check" CHECK ("unitNetMinor" >= 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_discountMinor_nonneg_check" CHECK ("discountMinor" >= 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_vatMinor_nonneg_check" CHECK ("vatMinor" >= 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_lineTotalMinor_nonneg_check" CHECK ("lineTotalMinor" >= 0);

-- OrderAppliedCoupon bounds
ALTER TABLE "OrderAppliedCoupon" ADD CONSTRAINT "OrderAppliedCoupon_position_nonneg_check" CHECK (position >= 0);
ALTER TABLE "OrderAppliedCoupon" ADD CONSTRAINT "OrderAppliedCoupon_discountPercentage_bounds_check" CHECK (
  "discountPercentage" >= 0 AND "discountPercentage" <= 100
);

-- DiscountCoupon bounds
ALTER TABLE "DiscountCoupon" ADD CONSTRAINT "DiscountCoupon_discountPercentage_bounds_check" CHECK (
  "discountPercentage" >= 0 AND "discountPercentage" <= 100
);

-- VatRate bounds
ALTER TABLE "VatRate" ADD CONSTRAINT "VatRate_vatRatePercent_bounds_check" CHECK (
  "vatRatePercent" >= 0 AND "vatRatePercent" <= 100
);

-- PriceList bounds when present
ALTER TABLE "PriceList" ADD CONSTRAINT "PriceList_gbpMinor_nonneg_check" CHECK (
  "gbpMinor" IS NULL OR "gbpMinor" >= 0
);
ALTER TABLE "PriceList" ADD CONSTRAINT "PriceList_eurMinor_nonneg_check" CHECK (
  "eurMinor" IS NULL OR "eurMinor" >= 0
);
