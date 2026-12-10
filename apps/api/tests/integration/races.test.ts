import { prisma } from '@e-commerce/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { customerCounts, disconnectDb, inTransaction, productStock, resetFixtures } from '../helpers/db.js';

const now = new Date('2026-06-01T12:00:00.000Z');
const clock = { now: () => now };

describe('persistence races', () => {
  beforeEach(async () => {
    await resetFixtures();
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it('lets only one of two concurrent creates reserve the last unit', async () => {
    const request = {
      email: 'ada@example.com',
      lines: [{ productId: 'last-unit', quantity: 1 }],
      couponCodes: [] as string[],
    };
    const results = await Promise.all([
      inTransaction(clock, (domain) => domain.createOrder(request)),
      inTransaction(clock, (domain) => domain.createOrder(request)),
    ]);
    const ok = results.filter((result) => result.ok);
    const blocked = results.filter((result) => !result.ok);
    expect(ok).toHaveLength(1);
    expect(blocked).toHaveLength(1);
    const lostStock = blocked[0];
    if (lostStock && !lostStock.ok) {
      expect(lostStock.code).toBe('insufficient_stock');
    }
    expect(await productStock('last-unit')).toBe(0);
  });

  it('lets one overlapping refund win and restocks once', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 2 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);
    expect(await productStock('keyboard')).toBe(8);

    const results = await Promise.all([
      inTransaction(clock, (domain) => domain.refundOrder({ orderId: created.value.id })),
      inTransaction(clock, (domain) => domain.refundOrder({ orderId: created.value.id })),
    ]);
    const ok = results.filter((result) => result.ok);
    const blocked = results.filter((result) => !result.ok);
    expect(ok).toHaveLength(1);
    expect(blocked).toHaveLength(1);
    const lostRefund = blocked[0];
    if (lostRefund && !lostRefund.ok) {
      expect(lostRefund.code).toBe('refund_not_allowed');
    }
    expect(await productStock('keyboard')).toBe(10);
    expect(await customerCounts('cust-gb')).toEqual({ completed: 1, abandoned: 0 });
  });

  it('skips expiry after a successful pay', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'mouse', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);

    const later = { now: () => new Date(now.getTime() + 10 * 60 * 1000) };
    const expiredId = await inTransaction(later, (domain) => domain.expireNextDueOrder());
    expect(expiredId).toBeNull();
    const row = await prisma.order.findUniqueOrThrow({ where: { id: created.value.id } });
    expect(row.status).toBe('confirmed');
    expect(row.paymentStatus).toBe('paid');
    expect(await productStock('mouse')).toBe(9);
  });
});
