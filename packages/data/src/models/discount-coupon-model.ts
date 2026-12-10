import type { ProductCategory } from "@prisma/client";

export class DiscountCouponModel {
  id: string;
  customerId: string;
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategory | null;

  constructor(fields: {
    id: string;
    customerId: string;
    code: string;
    expired: boolean;
    discountPercentage: number;
    category: ProductCategory | null;
  }) {
    this.id = fields.id;
    this.customerId = fields.customerId;
    this.code = fields.code;
    this.expired = fields.expired;
    this.discountPercentage = fields.discountPercentage;
    this.category = fields.category;
  }
}
