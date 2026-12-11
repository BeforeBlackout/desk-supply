import { prisma } from '@e-commerce/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectDb, inTransaction, productStock, resetFixtures } from '../helpers/db.js';

const now = new Date('2026-06-01T12:00:00.000Z');
const clock = { now: async () => now };

const okMailer = {
  async send() {
    return { ok: true as const };
  },
};

describe('order snapshot integrity', () => {
  beforeEach(async () => {
    await resetFixtures();
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it('stores buyer name and email on the order and keeps them after a customer rename', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    expect(created.value.customerName).toBe('GB shopper');
    expect(created.value.customerEmail).toBe('ada@example.com');

    const row = await prisma.order.findUniqueOrThrow({ where: { id: created.value.id } });
    expect(row.customerName).toBe('GB shopper');
    expect(row.customerEmail).toBe('ada@example.com');

    await prisma.customer.update({
      where: { id: 'cust-gb' },
      data: { name: 'Renamed shopper', email: 'renamed@example.com' },
    });

    const reread = await inTransaction(clock, (domain) => domain.getOrder(created.value.id));
    expect(reread).toMatchObject({
      ok: true,
      value: {
        id: created.value.id,
        customerName: 'GB shopper',
        customerEmail: 'ada@example.com',
      },
    });
  });

  it('builds the confirmation payload from the order snapshot', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    await prisma.customer.update({
      where: { id: 'cust-gb' },
      data: { name: 'Renamed shopper', email: 'renamed@example.com' },
    });
    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId: created.value.id, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);

    const claim = await inTransaction(clock, (domain) => domain.claimNextConfirmation([], { allowPending: true }));
    if (!claim || claim.terminal) throw new Error('Expected a confirmation claim.');
    const result = await okMailer.send({
      orderId: claim.orderId,
      attemptCount: claim.attemptCount - 1,
      payload: claim.payload,
    });
    const delivery = await inTransaction(clock, (domain) =>
      domain.finishConfirmation({
        orderId: claim.orderId,
        attemptCount: claim.attemptCount,
        result,
      }),
    );
    expect(delivery).toEqual({ orderId: created.value.id, status: 'sent' });

    const outbox = await prisma.emailOutbox.findUniqueOrThrow({ where: { orderId: created.value.id } });
    expect(outbox.payload).toMatchObject({
      orderId: created.value.id,
      customerName: 'GB shopper',
      customerEmail: 'ada@example.com',
    });
  });

  it('stores applied coupons as rows in apply order and returns them on the order', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [
          { productId: 'keyboard', quantity: 1 },
          { productId: 'stand', quantity: 1 },
        ],
        couponCodes: ['FURN10', 'ALL15'],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    expect(created.value.coupons).toEqual([
      { code: 'FURN10', discountPercentage: 10, category: 'furniture' },
      { code: 'ALL15', discountPercentage: 15, category: null },
    ]);

    const rows = await prisma.orderAppliedCoupon.findMany({
      where: { orderId: created.value.id },
      orderBy: { position: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      position: 0,
      code: 'FURN10',
      discountPercentage: 10,
      category: 'furniture',
    });
    expect(rows[1]).toMatchObject({
      position: 1,
      code: 'ALL15',
      discountPercentage: 15,
      category: null,
    });
  });

  it('stores no applied-coupon rows when the order has no coupon', async () => {
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    expect(created.value.coupons).toEqual([]);
    expect(await prisma.orderAppliedCoupon.count({ where: { orderId: created.value.id } })).toBe(0);
  });

  it('rejects illegal status, currency, payment, quantity, and coupon percent rows', async () => {
    const base = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'keyboard', quantity: 1 }],
        couponCodes: [],
      }),
    );
    if (!base.ok) throw new Error(base.message);
    const orderId = base.value.id;

    await expect(
      prisma.order.update({
        where: { id: orderId },
        data: { status: 'confirmed', paymentStatus: 'pending' },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.order.update({
        where: { id: orderId },
        data: { currency: 'EUR' },
      }),
    ).rejects.toThrow();

    const paid = await inTransaction(clock, (domain) =>
      domain.payOrder({ orderId, outcome: 'success' }),
    );
    if (!paid.ok) throw new Error(paid.message);
    await expect(
      prisma.paymentAttempt.create({ data: { orderId, outcome: 'success' } }),
    ).rejects.toThrow();

    await expect(
      prisma.orderLine.create({
        data: {
          orderId,
          position: 99,
          productId: 'stand',
          productName: 'Laptop stand',
          category: 'furniture',
          quantity: 0,
          unitNetMinor: 100,
          discountMinor: 0,
          vatMinor: 0,
          lineTotalMinor: 100,
          converted: false,
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.orderAppliedCoupon.create({
        data: {
          orderId,
          position: 0,
          code: 'BAD101',
          discountPercentage: 101,
          category: null,
        },
      }),
    ).rejects.toThrow();
  });

  it('allows inStock to go below zero on an oversell product', async () => {
    expect(await productStock('oversell-clip')).toBe(0);
    const created = await inTransaction(clock, (domain) =>
      domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'oversell-clip', quantity: 2 }],
        couponCodes: [],
      }),
    );
    if (!created.ok) throw new Error(created.message);
    expect(await productStock('oversell-clip')).toBe(-2);
  });
});
