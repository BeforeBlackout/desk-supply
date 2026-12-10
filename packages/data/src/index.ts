import { PrismaClient } from "@prisma/client";

export { PrismaClient };
export type {
  Customer,
  DeliveryCountry,
  EmailOutbox,
  EmailStatus,
  FxQuote,
  Order,
  OrderCurrency,
  OrderLine,
  OrderStatus,
  PaymentAttempt,
  PaymentOutcome,
  PaymentStatus,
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
  EmailOutboxModel,
  FxQuoteModel,
  OrderLineModel,
  OrderModel,
  PayOrderInput,
  RefundOrderInput,
  PaymentAttemptModel,
  VatRateModel,
} from "./models/index.js";
export { createCatalogStore } from "./catalog-store.js";
export { createOrderPorts } from "./order-store.js";
export { createRatesStore } from "./rates-store.js";

export const prisma = new PrismaClient();
