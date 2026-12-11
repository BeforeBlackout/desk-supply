import type { CatalogListInput, CatalogPrices, CustomerRecord, OrderView, Result } from '../ports/index.js';
import type {
  ConfirmationClaim,
  ConfirmationClaimOptions,
  ConfirmationDelivery,
  ConfirmationFinish,
  ExpireResult,
  OrderListInput,
  OrderListPage,
  OrderRequest,
  PayOrderResult,
  ReplayOrderRequest,
} from './order-services.js';
import type { PreparedOrder } from './price-order.js';

/**
 * Public use-case API.
 */
export type DomainServices = {
  refreshFx(): Promise<void>;
  refreshVat(): Promise<void>;
  listCatalogPrices(input: CatalogListInput): Promise<Result<CatalogPrices, 'fx_quote_not_stored'>>;
  findCustomer(email: string): Promise<Result<CustomerRecord>>;
  quoteOrder(input: OrderRequest): Promise<Result<PreparedOrder>>;
  createOrder(input: OrderRequest): Promise<Result<OrderView>>;
  listOrders(input?: OrderListInput): Promise<OrderListPage>;
  replayIdempotentOrder(input: ReplayOrderRequest): Promise<Result<OrderView>>;
  getOrder(id: string): Promise<Result<OrderView>>;
  payOrder(input: { orderId: string; outcome: 'success' | 'failure' }): Promise<PayOrderResult>;
  refundOrder(input: { orderId: string }): Promise<Result<OrderView>>;
  expireNextDueOrder(exceptOrderIds?: string[]): Promise<ExpireResult | null>;
  claimNextConfirmation(exceptOrderIds?: string[], options?: ConfirmationClaimOptions): Promise<ConfirmationClaim | null>;
  finishConfirmation(input: ConfirmationFinish): Promise<ConfirmationDelivery>;
};
