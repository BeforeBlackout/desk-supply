import { PrismaClient } from "@prisma/client";
import { slowQueryEvent, type SlowQueryEvent } from "./slow-query.js";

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
export { isSlowQuery, SLOW_QUERY_MS, slowQueryEvent, type SlowQueryEvent } from "./slow-query.js";

const slowQueryHandlers = new Set<(event: SlowQueryEvent) => void>();

export const prisma = new PrismaClient({
  log: [{ emit: "event", level: "query" }],
});

prisma.$on("query", (event) => {
  const slow = slowQueryEvent(event.duration, event.query);
  if (!slow) return;
  for (const handler of slowQueryHandlers) handler(slow);
});

/** Register a slow-query handler. Seed and tests leave this unset, so they stay quiet. */
export function onSlowQuery(handler: (event: SlowQueryEvent) => void): void {
  slowQueryHandlers.add(handler);
}
