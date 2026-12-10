import { PrismaClient } from "@prisma/client";

export { PrismaClient };
export type {
  Customer,
  DeliveryCountry,
  DiscountCoupon,
  EmailOutbox,
  EmailStatus,
  FxQuote,
  Order,
  OrderAppliedCoupon,
  OrderCurrency,
  OrderLine,
  OrderStatus,
  PaymentAttempt,
  PaymentOutcome,
  PaymentStatus,
  PriceList,
  Product,
  ProductCategory,
  RateRefreshOutcome,
  VatRate,
} from "@prisma/client";
export {
  CatalogQuery,
  CreateOrderInput,
  CreateOrderLineInput,
  CustomerQuery,
  DiscountCouponModel,
  EmailOutboxModel,
  FxQuoteModel,
  OrderLineModel,
  OrderModel,
  OrdersQuery,
  PayOrderInput,
  RefundOrderInput,
  PaymentAttemptModel,
  PriceListModel,
  VatRateModel,
} from "./models/index.js";
export { createCatalogStore } from "./catalog-store.js";
export { createDbClock } from "./db-clock.js";
export { createOrderPorts } from "./order-store.js";
export { createRatesStore } from "./rates-store.js";

export const prisma = new PrismaClient();
