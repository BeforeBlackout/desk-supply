import { createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain, type OrderFailure, type OrderResult, type OrderView, type PricedOrder } from '@e-commerce/domain';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DomainServices } from '@e-commerce/domain';
import { DOMAIN } from '../domain/domain.module.js';
import { OrderEvents } from './order-events.js';
import { OrderRollback, orderHttpException } from './order-http.js';

type OrderBody = {
  email: string;
  lines: Array<{ productId: string; quantity: number }>;
  couponCodes?: string[];
};

function requestOf(body: OrderBody) {
  return {
    email: body.email,
    lines: body.lines,
    couponCodes: body.couponCodes ?? [],
  };
}

function quoteBody(order: PricedOrder) {
  return {
    currency: order.currency,
    deliveryCountry: order.deliveryCountry,
    fxRate: order.fxRate,
    vatRatePercent: order.vatRatePercent,
    coupons: order.coupons,
    discountTotalMinor: order.discountTotalMinor,
    vatTotalMinor: order.vatTotalMinor,
    totalPayableMinor: order.totalPayableMinor,
    lines: order.lines,
  };
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @Inject(DOMAIN) private readonly domain: DomainServices,
    private readonly events: OrderEvents,
  ) {}

  findCustomer(email: string) {
    return this.unwrap(this.domain.findCustomer(email));
  }

  async quote(body: OrderBody) {
    const result = await this.domain.quoteOrder(requestOf(body));
    if (!result.ok) throw orderHttpException(result);
    return quoteBody(result.value);
  }

  async place(body: OrderBody): Promise<OrderView> {
    return this.inTransaction((domain) => domain.createOrder(requestOf(body)));
  }

  list() {
    return this.domain.listOrders();
  }

  get(id: string) {
    return this.unwrap(this.domain.getOrder(id));
  }

  async pay(orderId: string, outcome: 'success' | 'failure'): Promise<OrderView> {
    const result = await this.transact((domain) => domain.payOrder({ orderId, outcome }));
    if (result.newlyPaid) {
      this.events.emitPaid(result.value.id);
      this.logger.log(`Emitted ${'order.paid'} for ${result.value.id}`);
    }
    return result.value;
  }

  async refund(orderId: string): Promise<OrderView> {
    const result = await this.transact((domain) => domain.refundOrder({ orderId }));
    this.events.emitRefunded(result.value.id);
    this.logger.log(`Emitted ${'order.refunded'} for ${result.value.id}`);
    return result.value;
  }

  private async unwrap<T>(pending: Promise<OrderResult<T>>): Promise<T> {
    const result = await pending;
    if (!result.ok) throw orderHttpException(result);
    return result.value;
  }

  private inTransaction(run: (domain: DomainServices) => Promise<OrderResult<OrderView>>): Promise<OrderView> {
    return this.transact(run).then((result) => result.value);
  }

  private async transact<T extends { ok: true; value: OrderView }>(
    run: (domain: DomainServices) => Promise<T | OrderFailure>,
  ): Promise<T> {
    try {
      return await prisma.$transaction(async (tx) => {
        const domain = createDomain({
          ...createOrderPorts(tx),
          clock: { now: () => new Date() },
        });
        const result = await run(domain);
        if (!result.ok) throw new OrderRollback(result);
        return result;
      });
    } catch (error) {
      if (error instanceof OrderRollback) throw orderHttpException(error.failure);
      throw error;
    }
  }
}
