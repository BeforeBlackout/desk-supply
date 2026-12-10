export { createDomain } from './create-domain.js';
export type {
  AppliedCoupon,
  CatalogCursor,
  ConfirmationPayload,
  CustomerRecord,
  DeliveryCountryCode,
  DomainPorts,
  Mailer,
  OrderAction,
  OrderCurrencyCode,
  OrderFailure,
  Result,
  OrderView,
  PricedLine,
  PricedOrder,
  ProductCategoryCode,
  StoredCoupon,
} from './ports/index.js';
export type { DomainServices } from './services/index.js';
export type {
  ConfirmationDelivery,
  OrderListCursor,
  OrderListInput,
  OrderListPage,
  OrderListRange,
  OrderRequest,
} from './services/order-services.js';
