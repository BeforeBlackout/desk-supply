import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock } from './helpers/fakes.js';

describe('orders page', () => {
  it('returns 20 newest orders, then the remainder, and filters by id and date', async () => {
    const world = assessmentWorld();
    const clock = createClock('2026-06-01T12:00:00.000Z');
    const domain = world.domain(clock);
    const ids: string[] = [];
    for (let index = 0; index < 21; index += 1) {
      const created = await domain.createOrder({
        email: 'ada@example.com',
        lines: [{ productId: 'oversell-clip', quantity: 1 }],
        couponCodes: [],
      });
      if (!created.ok) throw new Error(created.message);
      ids.push(created.value.id);
      clock.advance(1000);
    }

    const first = await domain.listOrders();
    expect(first.orders).toHaveLength(20);
    expect(first.total).toBe(21);
    expect(first.limit).toBe(20);
    expect(first.orders[0]?.id).toBe(ids[20]);
    expect(first.previousCursor).toBeNull();
    expect(first.nextCursor).toEqual({
      createdAt: world.orders.get(ids[1])?.createdAt,
      id: ids[1],
      direction: 'next',
    });

    const second = await domain.listOrders({ cursor: first.nextCursor ?? undefined });
    expect(second.orders.map((order) => order.id)).toEqual([ids[0]]);
    expect(second.total).toBe(21);
    expect(second.previousCursor?.id).toBe(ids[0]);

    const hashed = await domain.listOrders({ q: `  #${ids[20]}  ` });
    expect(hashed.total).toBe(1);
    expect(hashed.orders.map((order) => order.id)).toEqual([ids[20]]);
    expect((await domain.listOrders({ q: '  #  ' })).total).toBe(21);

    const oldest = world.orders.get(ids[0]);
    if (!oldest) throw new Error('The oldest order is missing.');
    oldest.createdAt = new Date((await clock.now()).getTime() - 40 * 24 * 60 * 60 * 1000);
    const recent = await domain.listOrders({ range: '30d' });
    expect(recent.total).toBe(20);
    expect(recent.orders.some((order) => order.id === ids[0])).toBe(false);

    const halfYearAgo = new Date(await clock.now());
    halfYearAgo.setMonth(halfYearAgo.getMonth() - 7);
    oldest.createdAt = halfYearAgo;
    const withinSixMonths = await domain.listOrders({ range: '6m' });
    expect(withinSixMonths.total).toBe(20);
    expect(withinSixMonths.orders.some((order) => order.id === ids[0])).toBe(false);
    expect((await domain.listOrders({ range: 'all' })).total).toBe(21);
  });
});
