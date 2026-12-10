import type { CatalogListInput, CatalogPrices, CustomerRecord, OrderResult, OrderView } from '../ports/index.js';
import type { ConfirmationDelivery, OrderRequest, PayOrderResult } from './order-services.js';
import type { PreparedOrder } from './price-order.js';

/**
 * Application services returned by createDomain.
 * Add use-case services here as features land.
 */
export type DomainServices = {
  refreshFx(): Promise<void>;
  refreshVat(): Promise<void>;
  listCatalogPrices(input: CatalogListInput): Promise<CatalogPrices>;
  findCustomer(email: string): Promise<OrderResult<CustomerRecord>>;
  quoteOrder(input: OrderRequest): Promise<OrderResult<PreparedOrder>>;
  createOrder(input: OrderRequest): Promise<OrderResult<OrderView>>;
  listOrders(): Promise<OrderView[]>;
  getOrder(id: string): Promise<OrderResult<OrderView>>;
  payOrder(input: { orderId: string; outcome: 'success' | 'failure' }): Promise<PayOrderResult>;
  refundOrder(input: { orderId: string }): Promise<OrderResult<OrderView>>;
  expireNextDueOrder(): Promise<string | null>;
  deliverNextConfirmation(exceptOrderIds?: string[]): Promise<ConfirmationDelivery | null>;
};
