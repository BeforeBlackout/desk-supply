import type {
  DeliveryCountry,
  OrderCurrency,
  OrderStatus,
  PaymentStatus,
  ProductCategory,
} from "@prisma/client";

export type AppliedCouponSnapshot = {
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
};

interface OrderFields {
  id: string;
  customerId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: OrderCurrency;
  deliveryCountry: DeliveryCountry;
  fxRate: string | null;
  vatRatePercent: number;
  appliedCoupons: AppliedCouponSnapshot[];
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class OrderModel {
  constructor(fields: OrderFields) {
    Object.assign(this, fields);
  }
}

export interface OrderModel extends OrderFields {}
