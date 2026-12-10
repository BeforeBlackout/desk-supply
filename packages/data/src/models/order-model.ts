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

export class OrderModel {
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

  constructor(fields: {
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
  }) {
    this.id = fields.id;
    this.customerId = fields.customerId;
    this.status = fields.status;
    this.paymentStatus = fields.paymentStatus;
    this.currency = fields.currency;
    this.deliveryCountry = fields.deliveryCountry;
    this.fxRate = fields.fxRate;
    this.vatRatePercent = fields.vatRatePercent;
    this.appliedCoupons = fields.appliedCoupons;
    this.discountTotalMinor = fields.discountTotalMinor;
    this.vatTotalMinor = fields.vatTotalMinor;
    this.totalPayableMinor = fields.totalPayableMinor;
    this.expiresAt = fields.expiresAt;
    this.createdAt = fields.createdAt;
    this.updatedAt = fields.updatedAt;
  }
}
