-- CreateTable
CREATE TABLE "DiscountCoupon" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expired" BOOLEAN NOT NULL,
    "discountPercentage" INTEGER NOT NULL,
    "category" "ProductCategory",

    CONSTRAINT "DiscountCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceList" (
    "productId" TEXT NOT NULL,
    "gbpMinor" INTEGER,
    "eurMinor" INTEGER,

    CONSTRAINT "PriceList_pkey" PRIMARY KEY ("productId")
);

-- CreateIndex
CREATE INDEX "DiscountCoupon_customerId_idx" ON "DiscountCoupon"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "DiscountCoupon_customerId_code_key" ON "DiscountCoupon"("customerId", "code");

-- AddForeignKey
ALTER TABLE "DiscountCoupon" ADD CONSTRAINT "DiscountCoupon_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceList" ADD CONSTRAINT "PriceList_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate coupon JSON into DiscountCoupon rows
INSERT INTO "DiscountCoupon" ("id", "customerId", "code", "expired", "discountPercentage", "category")
SELECT
    md5(c.id || ':' || coupon.ord::text || ':' || coalesce(coupon.elem->>'code', '')),
    c.id,
    coupon.elem->>'code',
    (coupon.elem->>'expired')::boolean,
    (coupon.elem->>'discountPercentage')::integer,
    CASE
        WHEN coupon.elem->>'category' IS NULL OR coupon.elem->>'category' = 'null' THEN NULL
        ELSE (coupon.elem->>'category')::"ProductCategory"
    END
FROM "Customer" AS c
CROSS JOIN LATERAL jsonb_array_elements(
    CASE
        WHEN jsonb_typeof(c."discountCoupons") = 'array' THEN c."discountCoupons"
        ELSE '[]'::jsonb
    END
) WITH ORDINALITY AS coupon(elem, ord)
WHERE jsonb_typeof(coupon.elem) = 'object'
  AND coalesce(coupon.elem->>'code', '') <> ''
  AND jsonb_typeof(coupon.elem->'expired') = 'boolean'
  AND jsonb_typeof(coupon.elem->'discountPercentage') = 'number';

-- Migrate priceList JSON into PriceList rows (one per product)
INSERT INTO "PriceList" ("productId", "gbpMinor", "eurMinor")
SELECT
    p.id,
    CASE
        WHEN jsonb_typeof(p."priceList"->'gbpMinor') = 'number'
             AND (p."priceList"->>'gbpMinor') ~ '^[0-9]+$'
        THEN (p."priceList"->>'gbpMinor')::integer
        ELSE NULL
    END,
    CASE
        WHEN jsonb_typeof(p."priceList"->'eurMinor') = 'number'
             AND (p."priceList"->>'eurMinor') ~ '^[0-9]+$'
        THEN (p."priceList"->>'eurMinor')::integer
        ELSE NULL
    END
FROM "Product" AS p;

-- AlterTable
ALTER TABLE "Customer" DROP COLUMN "discountCoupons";

-- AlterTable
ALTER TABLE "Product" DROP COLUMN "priceList";
