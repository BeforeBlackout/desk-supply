import { prisma } from '@e-commerce/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { customerCounts, disconnectDb, inTransaction, productStock, resetFixtures } from '../helpers/db.js';

const now = new Date('2026-06-01T12:00:00.000Z');
const clock = { now: async () => now };

describe('sequential persistence paths', () => {
  beforeEach(async () => {
    await resetFixtures();
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it('rejects a coupon that matches no line and writes no order', async () => {
    const result = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: ['FURN10'],
      }),
    );
    expect(result).toMatchObject({ ok: false, code: 'coupon_invalid' });
    expect(await prisma.order.count()).toBe(0);
    expect(await productStock('keyboard')).toBe(10);
  });

  it('rejects create when VAT is missing', async () => {
    await prisma.vatRate.delete({ where: { country: 'GB' } });
    const result = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    expect(result).toMatchObject({ ok: false, code: 'rates_unavailable' });
  });

  it('rejects create when a converted line is missing FX', async () => {
    await prisma.fxQuote.delete({ where: { id: 'fx-eur-gbp' } });
    const result = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'eur-cable', quantity: 1 }],
        couponCodes: [],
      }),
    );
    expect(result).toMatchObject({ ok: false, code: 'rates_unavailable' });
  });

  it('retries a failed payment then succeeds once', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const failed = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'failure' }),
    );
    if (!failed.ok) throw new Error(failed.message);
    expect(failed.newlyPaid).toBe(false);
    expect(await productStock('keyboard')).toBe(9);
    expect(await customerCounts('cust-gb')).toEqual({ completed: 0, abandoned: 0 });
    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);
    expect(paid.newlyPaid).toBe(true);
    const replay = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!replay.ok) throw new Error(replay.message);
    expect(replay.newlyPaid).toBe(false);
    expect(await prisma.paymentAttempt.count({ where: { orderId: created.value.id } })).toBe(2);
    expect(await customerCounts('cust-gb')).toEqual({ completed: 1, abandoned: 0 });
  });
});
