import type { ProductCategoryCode } from './catalog.js';
import type { ConfirmationPayload } from './mailer.js';
import type { DeliveryCountryCode, OrderCurrencyCode } from './rates.js';

export type OrderFailureCode =
  | 'customer_not_found'
  | 'customer_ambiguous'
  | 'product_not_found'
  | 'product_not_priced'
  | 'rates_unavailable'
  | 'coupon_invalid'
  | 'insufficient_stock'
  | 'payment_not_allowed'
  | 'refund_not_allowed'
  | 'order_not_found'
  | 'idempotency_conflict';

export type Failure<Code extends string> = { ok: false; code: Code; message: string };

export type OrderFailure = Failure<OrderFailureCode>;

export type Success<T> = { ok: true; value: T };

export type Result<T, Code extends string = OrderFailureCode> = Success<T> | Failure<Code>;

export type StoredCoupon = {
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategoryCode | null;
};

export type AppliedCoupon = {
  code: string;
  discountPercentage: number;
  category: ProductCategoryCode | null;
};

export type CustomerRecord = {
  id: string;
  name: string;
  email: string;
  deliveryCountry: DeliveryCountryCode;
  orderCurrency: OrderCurrencyCode;
  coupons: StoredCoupon[];
};

export type OrderableProduct = {
  id: string;
  name: string;
  category: ProductCategoryCode | null;
  gbpMinor: number | null;
  eurMinor: number | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
};

export type RequestedLine = {
  productId: string;
  quantity: number;
};

export type PricedLine = {
  position: number;
  productId: string;
  productName: string;
  category: ProductCategoryCode | null;
  quantity: number;
  unitNetMinor: number;
  discountMinor: number;
  vatMinor: number;
  lineTotalMinor: number;
  converted: boolean;
};

export type PricedOrder = {
  currency: OrderCurrencyCode;
  deliveryCountry: DeliveryCountryCode;
  fxRate: string | null;
  vatRatePercent: number;
  coupons: AppliedCoupon[];
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  lines: PricedLine[];
};

export type OrderStatusCode = 'awaiting_payment' | 'confirmed' | 'refunded';
export type PaymentStatusCode = 'pending' | 'failed' | 'paid' | 'expired' | 'refunded';
export type OrderAction = 'pay' | 'refund';

export type OrderView = PricedOrder & {
  id: string;
  customerEmail: string;
  customerName: string;
  status: OrderStatusCode;
  paymentStatus: PaymentStatusCode;
  createdAt: Date;
  expiresAt: Date;
  actions: OrderAction[];
};

export type StoredOrder = Omit<OrderView, 'actions'>;

export type Customers = {
  findByEmail(email: string): Promise<CustomerRecord[]>;
};

export type OrderProducts = {
  findByIds(ids: string[]): Promise<OrderableProduct[]>;
};

export type VatRates = {
  find(country: DeliveryCountryCode): Promise<number | null>;
};

export type StockReservation = {
  decrement(input: { productId: string; quantity: number }): Promise<boolean>;
};

export type NewOrder = PricedOrder & {
  customerId: string;
  customerEmail: string;
  customerName: string;
  createdAt: Date;
  expiresAt: Date;
  idempotencyKey?: string | null;
};

export type OrderPageCursor = {
  createdAt: Date;
  id: string;
  direction: 'next' | 'prev';
};

export type OrderPageQuery = {
  needle: string | null;
  createdFrom: Date | null;
  cursor: OrderPageCursor | null;
  limit: number;
};

export type OrderPage = {
  rows: StoredOrder[];
  total: number;
  hasNext: boolean;
  hasPrevious: boolean;
};

export type PendingConfirmation = {
  orderId: string;
  attemptCount: number;
  payload: unknown;
  lastError: string | null;
};

export type ConfirmationAttempt = {
  orderId: string;
  status: 'pending' | 'sent' | 'failed';
  attemptCount: number;
  lastError: string | null;
  sentAt: Date | null;
  claimedAt: null;
};

export type Orders = {
  insert(input: NewOrder): Promise<StoredOrder>;
  find(id: string): Promise<StoredOrder | null>;
  findByIdempotencyKey(key: string): Promise<StoredOrder | null>;
  page(input: OrderPageQuery): Promise<OrderPage>;
  markPaid(id: string, now: Date): Promise<StoredOrder | null>;
  markFailed(id: string, now: Date): Promise<StoredOrder | null>;
  markRefunded(id: string): Promise<StoredOrder | null>;
  claimDue(now: Date, exceptOrderIds?: string[]): Promise<string | null>;
  expire(id: string): Promise<boolean>;
  claimPendingConfirmation(exceptOrderIds: string[], claimableAt: Date): Promise<PendingConfirmation | null>;
  claimPaidOrderWithoutConfirmation(exceptOrderIds: string[]): Promise<StoredOrder | null>;
  insertConfirmation(input: { orderId: string; payload: ConfirmationPayload; claimedAt: Date }): Promise<void>;
  leaseConfirmation(input: { orderId: string; claimedAt: Date }): Promise<number>;
  recordConfirmationAttempt(input: ConfirmationAttempt): Promise<void>;
};
