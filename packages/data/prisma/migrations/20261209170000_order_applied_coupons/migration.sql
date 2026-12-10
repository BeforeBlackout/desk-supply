-- AlterTable
ALTER TABLE "Order" DROP COLUMN "couponCode",
DROP COLUMN "couponDiscountPercentage",
DROP COLUMN "couponCategory";

ALTER TABLE "Order" ADD COLUMN "appliedCoupons" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "OrderLine" ADD COLUMN "position" INTEGER;

UPDATE "OrderLine" AS line
SET "position" = numbered.position
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "orderId" ORDER BY id) - 1 AS position
  FROM "OrderLine"
) AS numbered
WHERE line.id = numbered.id;

ALTER TABLE "OrderLine" ALTER COLUMN "position" SET NOT NULL;

CREATE UNIQUE INDEX "OrderLine_orderId_position_key" ON "OrderLine"("orderId", "position");
