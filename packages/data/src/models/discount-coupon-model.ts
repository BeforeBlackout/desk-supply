import type { ProductCategory } from "@prisma/client";

interface DiscountCouponFields {
  id: string;
  customerId: string;
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategory | null;
}

export class DiscountCouponModel {
  constructor(fields: DiscountCouponFields) {
    Object.assign(this, fields);
  }
}

export interface DiscountCouponModel extends DiscountCouponFields {}
