export type {
  Clock,
  DeliveryCountryCode,
  FxQuoteResult,
  FxSource,
  FxStore,
  OrderCurrencyCode,
  RateFailureReason,
  VatRateResult,
  VatSource,
  VatStore,
} from './rates.js';

export type {
  CatalogCursor,
  CatalogListInput,
  CatalogOmission,
  CatalogOrder,
  CatalogPrices,
  CatalogProductRecord,
  FxQuoteReader,
  PricedCatalogProduct,
  ProductCatalog,
  ProductCategoryCode,
} from './catalog.js';

export type { ConfirmationPayload, Mailer, MailerResult } from './mailer.js';

export type {
  AppliedCoupon,
  CustomerRecord,
  Customers,
  NewOrder,
  OrderAction,
  OrderPage,
  OrderPageCursor,
  OrderPageQuery,
  OrderFailure,
  OrderFailureCode,
  OrderProducts,
  OrderStatusCode,
  Result,
  Success,
  OrderView,
  OrderableProduct,
  Orders,
  PendingConfirmation,
  PaymentStatusCode,
  PricedLine,
  PricedOrder,
  RequestedLine,
  StockReservation,
  StoredCoupon,
  StoredOrder,
  VatRates,
} from './orders.js';

import type { FxQuoteReader, ProductCatalog } from './catalog.js';
import type { Mailer } from './mailer.js';
import type { Customers, OrderProducts, Orders, StockReservation, VatRates } from './orders.js';
import type { Clock, FxSource, FxStore, VatSource, VatStore } from './rates.js';

/**
 * Outbound ports implemented by api/worker (or @e-commerce/data adapters).
 * The API leaves the rate source ports unset. Only the worker queries FX and VAT.
 * The API reads stored products and stored FX quotes.
 * Only the worker receives the mailer. The API does not send mail.
 */
export type DomainPorts = {
  fxSource?: FxSource;
  vatSource?: VatSource;
  fxStore?: FxStore;
  vatStore?: VatStore;
  clock?: Clock;
  products?: ProductCatalog;
  fxQuotes?: FxQuoteReader;
  customers?: Customers;
  orderProducts?: OrderProducts;
  vatRates?: VatRates;
  stock?: StockReservation;
  orders?: Orders;
  mailer?: Mailer;
};
