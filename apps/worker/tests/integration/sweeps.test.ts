import { prisma } from '@e-commerce/data';
import { createDomain, type Mailer } from '@e-commerce/domain';
import { createRateSession } from '../../src/rates/rate-session.js';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { OrderEmailService } from '../../src/orders/order-email.service.js';
import { customerCounts, disconnectDb, inTransaction, productStock, resetFixtures } from '../helpers/db.js';

const now = new Date('2026-06-01T12:00:00.000Z');
const clock = { now: async () => now };

function mailer(failFirst = true): Mailer {
  return {
    async send(input) {
      if (failFirst && input.attemptCount === 0) {
        return { ok: false, message: 'The confirmation email could not be sent.' };
      }
      return { ok: true };
    },
  };
}

async function deliverOnce(send: Mailer) {
  const claim = await inTransaction(clock, (domain) => domain.claimNextConfirmation([], { allowPending: true }));
  if (!claim) return null;
  if (claim.terminal) return { orderId: claim.orderId, status: 'failed' as const };
  const result = await send.send({
    orderId: claim.orderId,
    attemptCount: claim.attemptCount - 1,
    payload: claim.payload,
  });
  return inTransaction(clock, (domain) =>
    domain.finishConfirmation({
      orderId: claim.orderId,
      attemptCount: claim.attemptCount,
      result,
    }),
  );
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
    const later = { now: async () => new Date(now.getTime() + 10 * 60 * 1000) };
    const expired = await inTransaction(later, (domain) => domain.expireNextDueOrder());
    expect(expired).toEqual({ id: created.value.id, expired: true });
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
    const later = { now: async () => new Date(now.getTime() + 10 * 60 * 1000) };
    const expired = await inTransaction(later, (domain) => domain.expireNextDueOrder());
    expect(expired).toEqual({ id: created.value.id, expired: true });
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

    const first = await deliverOnce(mailer());
    expect(first).toEqual({ orderId: created.value.id, status: 'pending' });
    const pending = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(pending.status).toBe('pending');
    expect(pending.attemptCount).toBe(1);

    const second = await deliverOnce(mailer());
    expect(second).toEqual({ orderId: created.value.id, status: 'sent' });
    const sent = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(sent.status).toBe('sent');
    expect(sent.attemptCount).toBe(2);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: created.value.id } });
    expect(order.status).toBe('confirmed');
    expect(order.paymentStatus).toBe('paid');
  });

  it('marks the outbox failed after three unsuccessful attempts', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    await inTransaction(clock, (domain) => domain.payOrder({ orderId: created.value.id, outcome: 'success' }));
    const alwaysFail = {
      async send() {
        return { ok: false as const, message: 'The confirmation email could not be sent.' };
      },
    };
    expect(await deliverOnce(alwaysFail)).toEqual({
      orderId: created.value.id,
      status: 'pending',
    });
    expect(await deliverOnce(alwaysFail)).toEqual({
      orderId: created.value.id,
      status: 'pending',
    });
    expect(await deliverOnce(alwaysFail)).toEqual({
      orderId: created.value.id,
      status: 'failed',
    });
    const row = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(row.status).toBe('failed');
    expect(row.attemptCount).toBe(3);
    expect(row.claimedAt).toBeNull();
    expect(await deliverOnce(alwaysFail)).toBeNull();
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
    const delivery = await deliverOnce(mailer());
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
    await deliverOnce(mailer());
    await inTransaction(clock, (domain) => domain.refundOrder({ orderId: created.value.id }));
    const sent = await deliverOnce(mailer());
    expect(sent).toEqual({ orderId: created.value.id, status: 'sent' });
    expect(await customerCounts('cust-gb')).toEqual({ completed: 1, abandoned: 0 });
  });

  it('keeps stored FX and VAT on a failed refresh', async () => {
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
      isolateRateRefresh: createRateSession(prisma),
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

  it('writes nothing for an FX pair when the source throws', async () => {
    const quotes: string[] = [];
    const domain = createDomain({
      fxSource: {
        async quote(input) {
          quotes.push(`${input.base}${input.quote}`);
          throw new Error('fx boom');
        },
      },
      vatSource: {
        async rate() {
          return { ok: true, country: 'GB' as const, vatRatePercent: 21 };
        },
      },
      isolateRateRefresh: createRateSession(prisma),
      clock,
    });
    await expect(domain.refreshFx()).rejects.toThrow('fx boom');
    expect(quotes).toEqual(['GBPEUR']);
    const gbp = await prisma.fxQuote.findUniqueOrThrow({ where: { id: 'fx-gbp-eur' } });
    const eur = await prisma.fxQuote.findUniqueOrThrow({ where: { id: 'fx-eur-gbp' } });
    expect(gbp.rate.toFixed(10)).toBe('1.1700000000');
    expect(gbp.lastOutcome).toBe('ok');
    expect(eur.lastOutcome).toBe('ok');
  });

  it('does not retry a thrown send for the same order in one tick', async () => {
    const first = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!first.ok) throw new Error(first.message);
    const second = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'mouse', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!second.ok) throw new Error(second.message);
    await inTransaction(clock, (domain) => domain.payOrder({ orderId: first.value.id, outcome: 'success' }));
    await inTransaction(clock, (domain) => domain.payOrder({ orderId: second.value.id, outcome: 'success' }));

    const sends: string[] = [];
    const service = new OrderEmailService({
      async send(input) {
        sends.push(input.orderId);
        throw new Error('smtp down');
      },
    });
    await service.deliverConfirmations();
    expect(sends.sort()).toEqual([first.value.id, second.value.id].sort());
    const rows = await prisma.emailOutbox.findMany();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.orderId).sort()).toEqual([first.value.id, second.value.id].sort());
    for (const row of rows) {
      expect(row.status).toBe('pending');
      expect(row.attemptCount).toBe(1);
      expect(row.claimedAt).toBeNull();
      expect(row.lastError).toBe('smtp down');
    }
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: first.value.id } });
    expect(paid.status).toBe('confirmed');
    expect(paid.paymentStatus).toBe('paid');
  });
});
