import { createRatesStore, prisma } from '@e-commerce/data';
import { createDomain } from '@e-commerce/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { customerCounts, disconnectDb, inTransaction, productStock, resetFixtures } from '../helpers/db.js';

const now = new Date('2026-06-01T12:00:00.000Z');
const clock = { now: () => now };

function mailer(failFirst = true) {
  return {
    async send(input: { attemptCount: number }) {
      if (failFirst && input.attemptCount === 0) {
        return { ok: false as const, message: 'The confirmation email could not be sent.' };
      }
      return { ok: true as const };
    },
  };
}

describe('worker sweeps', () => {
  beforeEach(async () => {
    await resetFixtures();
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it('expires an unpaid order, restocks, and increments abandoned', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'mouse', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const later = { now: () => new Date(now.getTime() + 10 * 60 * 1000) };
    const expiredId = await inTransaction(later, (domain) => domain.expireNextDueOrder());
    expect(expiredId).toBe(created.value.id);
    expect(await productStock('mouse')).toBe(10);
    expect(await customerCounts('cust-gb')).toEqual({ completed: 0, abandoned: 1 });
    const row = await prisma.order.findUniqueOrThrow({ where: { id: created.value.id } });
    expect(row.paymentStatus).toBe('expired');
  });

  it('restocks an expired order whose lines are stored opposite product-id order', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [
          { productId: 'stand', quantity: 1 },
          { productId: 'keyboard', quantity: 1 },
        ],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const lines = await prisma.orderLine.findMany({
      where: { orderId: created.value.id },
      orderBy: { position: 'asc' },
    });
    expect(lines.map((line) => line.productId)).toEqual(['stand', 'keyboard']);
    const later = { now: () => new Date(now.getTime() + 10 * 60 * 1000) };
    const expiredId = await inTransaction(later, (domain) => domain.expireNextDueOrder());
    expect(expiredId).toBe(created.value.id);
    expect(await productStock('stand')).toBe(10);
    expect(await productStock('keyboard')).toBe(10);
  });

  it('queues confirmation pending then sent without changing the paid order', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);

    const first = await inTransaction(clock, (domain) => domain.deliverNextConfirmation(), { mailer: mailer() });
    expect(first).toEqual({ orderId: created.value.id, status: 'pending' });
    const pending = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(pending.status).toBe('pending');
    expect(pending.attemptCount).toBe(1);

    const second = await inTransaction(clock, (domain) => domain.deliverNextConfirmation(), { mailer: mailer() });
    expect(second).toEqual({ orderId: created.value.id, status: 'sent' });
    const sent = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(sent.status).toBe('sent');
    expect(sent.attemptCount).toBe(2);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: created.value.id } });
    expect(order.status).toBe('confirmed');
    expect(order.paymentStatus).toBe('paid');
  });

  it('skips queue when the order is refunded before an outbox row exists', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    await inTransaction(clock, (domain) => domain.payOrder({ orderId: created.value.id, outcome: 'success' }));
    await inTransaction(clock, (domain) => domain.refundOrder({ orderId: created.value.id }));
    const delivery = await inTransaction(clock, (domain) => domain.deliverNextConfirmation(), { mailer: mailer() });
    expect(delivery).toBeNull();
    expect(await prisma.emailOutbox.count()).toBe(0);
  });

  it('still sends a pending row after a refund', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    await inTransaction(clock, (domain) => domain.payOrder({ orderId: created.value.id, outcome: 'success' }));
    await inTransaction(clock, (domain) => domain.deliverNextConfirmation(), { mailer: mailer() });
    await inTransaction(clock, (domain) => domain.refundOrder({ orderId: created.value.id }));
    const sent = await inTransaction(clock, (domain) => domain.deliverNextConfirmation(), { mailer: mailer() });
    expect(sent).toEqual({ orderId: created.value.id, status: 'sent' });
    expect(await customerCounts('cust-gb')).toEqual({ completed: 1, abandoned: 0 });
  });

  it('keeps stored FX and VAT on a failed refresh', async () => {
    const rates = createRatesStore(prisma);
    const domain = createDomain({
      fxSource: {
        async quote() {
          return { ok: false, reason: 'rate_limited' };
        },
      },
      vatSource: {
        async rate() {
          return { ok: false, reason: 'down' };
        },
      },
      fxStore: rates.fx,
      vatStore: rates.vat,
      clock,
    });
    await domain.refreshFx();
    await domain.refreshVat();
    const fx = await prisma.fxQuote.findUniqueOrThrow({ where: { id: 'fx-gbp-eur' } });
    expect(fx.rate.toFixed(10)).toBe('1.1700000000');
    expect(fx.lastOutcome).toBe('rate_limited');
    const vat = await prisma.vatRate.findUniqueOrThrow({ where: { country: 'GB' } });
    expect(vat.vatRatePercent).toBe(20);
    expect(vat.lastOutcome).toBe('down');
  });
});
