import { EventEmitter } from 'node:events';
import { Injectable } from '@nestjs/common';

export const ORDER_PAID = 'order.paid';
export const ORDER_REFUNDED = 'order.refunded';

export type OrderPaidEvent = { orderId: string };
export type OrderRefundedEvent = { orderId: string };

@Injectable()
export class OrderEvents {
  private readonly emitter = new EventEmitter();

  emitPaid(orderId: string): void {
    this.emitter.emit(ORDER_PAID, { orderId } satisfies OrderPaidEvent);
  }

  onPaid(listener: (event: OrderPaidEvent) => void): void {
    this.emitter.on(ORDER_PAID, listener);
  }

  emitRefunded(orderId: string): void {
    this.emitter.emit(ORDER_REFUNDED, { orderId } satisfies OrderRefundedEvent);
  }

  onRefunded(listener: (event: OrderRefundedEvent) => void): void {
    this.emitter.on(ORDER_REFUNDED, listener);
  }
}
