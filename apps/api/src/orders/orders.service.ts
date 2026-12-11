import { createDbClock, createOrderPorts, prisma } from '@e-commerce/data';
import {
  createDomain,
  type OrderFailure,
  type OrderListInput,
  type OrderView,
  type PricedOrder,
  type Result,
} from '@e-commerce/domain';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DomainServices } from '@e-commerce/domain';
import { DomainException } from '../common/domain-exception.js';
import { DOMAIN } from '../domain/domain.module.js';
import { requestContext } from '../logging/request-context.js';

function requestIdField(): { requestId?: string } {
  const requestId = requestContext.getStore()?.requestId;
  return requestId ? { requestId } : {};
}

type OrderBody = {
  email: string;
  lines: Array<{ productId: string; quantity: number }>;
  couponCodes?: string[];
};

function requestOf(body: OrderBody, idempotencyKey?: string) {
  return {
    email: body.email,
    lines: body.lines,
    couponCodes: body.couponCodes ?? [],
    idempotencyKey,
  };
}

function isIdempotencyConflict(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const record = current as { code?: unknown; meta?: { modelName?: unknown; target?: unknown }; cause?: unknown };
    if (record.code === 'P2002') {
      const target = record.meta?.target;
      const targetText = Array.isArray(target) ? target.map(String).join(',') : typeof target === 'string' ? target : '';
      if (targetText.includes('idempotencyKey') || record.meta?.modelName === 'Order') return true;
    }
    current = record.cause;
  }
  return false;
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

  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  async quote(body: OrderBody) {
    const result = await this.domain.quoteOrder(requestOf(body));
    if (!result.ok) throw new DomainException('order', result);
    return quoteBody(result.value);
  }

  async place(body: OrderBody, idempotencyKey: string): Promise<OrderView> {
    const request = requestOf(body, idempotencyKey);
    try {
      return await this.inTransaction((domain) => domain.createOrder(request));
    } catch (error) {
      if (!isIdempotencyConflict(error)) throw error;
      const replay = await this.domain.replayIdempotentOrder({ ...request, idempotencyKey });
      if (!replay.ok) {
        if (replay.code === 'order_not_found') throw error;
        throw new DomainException('order', replay);
      }
      return replay.value;
    }
  }

  list(input: OrderListInput = {}) {
    return this.domain.listOrders(input);
  }

  get(id: string) {
    return this.unwrap(this.domain.getOrder(id));
  }

  async pay(orderId: string, outcome: 'success' | 'failure'): Promise<OrderView> {
    const result = await this.transact((domain) => domain.payOrder({ orderId, outcome }));
    if (result.newlyPaid) {
      this.logger.log('order.paid', { orderId: result.value.id, ...requestIdField() });
    }
    return result.value;
  }

  async refund(orderId: string): Promise<OrderView> {
    const result = await this.transact((domain) => domain.refundOrder({ orderId }));
    this.logger.log('order.refunded', { orderId: result.value.id, ...requestIdField() });
    return result.value;
  }

  private async unwrap<T>(pending: Promise<Result<T>>): Promise<T> {
    const result = await pending;
    if (!result.ok) throw new DomainException('order', result);
    return result.value;
  }

  private inTransaction(run: (domain: DomainServices) => Promise<Result<OrderView>>): Promise<OrderView> {
    return this.transact(run).then((result) => result.value);
  }

  private async transact<T extends { ok: true; value: OrderView }>(
    run: (domain: DomainServices) => Promise<T | OrderFailure>,
  ): Promise<T> {
    return prisma.$transaction(async (tx) => {
      const domain = createDomain({
        ...createOrderPorts(tx),
        clock: createDbClock(tx),
      });
      const result = await run(domain);
      if (!result.ok) throw new DomainException('order', result);
      return result;
    });
  }
}
