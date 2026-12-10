import type { CatalogListInput, CatalogPrices, CustomerRecord, OrderView, Result } from '../ports/index.js';
import type {
  ConfirmationDelivery,
  ExpireResult,
  OrderListInput,
  OrderListPage,
  OrderRequest,
  PayOrderResult,
} from './order-services.js';
import type { PreparedOrder } from './price-order.js';

/**
 * Application services returned by createDomain.
 * Add use-case services here as features land.
 */
export type DomainServices = {
  refreshFx(): Promise<void>;
  refreshVat(): Promise<void>;
  listCatalogPrices(input: CatalogListInput): Promise<CatalogPrices>;
  findCustomer(email: string): Promise<Result<CustomerRecord>>;
  quoteOrder(input: OrderRequest): Promise<Result<PreparedOrder>>;
  createOrder(input: OrderRequest): Promise<Result<OrderView>>;
  listOrders(input?: OrderListInput): Promise<OrderListPage>;
  replayIdempotentOrder(input: OrderRequest): Promise<Result<OrderView>>;
  getOrder(id: string): Promise<Result<OrderView>>;
  payOrder(input: { orderId: string; outcome: 'success' | 'failure' }): Promise<PayOrderResult>;
  refundOrder(input: { orderId: string }): Promise<Result<OrderView>>;
  expireNextDueOrder(exceptOrderIds?: string[]): Promise<ExpireResult | null>;
  deliverNextConfirmation(exceptOrderIds?: string[]): Promise<ConfirmationDelivery | null>;
};
