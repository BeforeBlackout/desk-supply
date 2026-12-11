import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock, createMailer } from './helpers/fakes.js';

async function placeAda(world = assessmentWorld(), clock = createClock()) {
  const domain = world.domain(clock, createMailer());
  const created = await domain.createOrder({
    email: 'ada@example.com',
    lines: [{ productId: 'keyboard', quantity: 2 }],
    couponCodes: [],
  });
  if (!created.ok) throw new Error(created.message);
  return { world, clock, domain, order: created.value };
}

describe('payOrder', () => {
  it('records a failure, keeps the reservation, and allows retry', async () => {
    const { world, domain, order } = await placeAda();
    const failed = await domain.payOrder({ orderId: order.id, outcome: 'failure' });
    if (!failed.ok) throw new Error(failed.message);
    expect(failed.value.paymentStatus).toBe('failed');
    expect(failed.value.status).toBe('awaiting_payment');
    expect(failed.value.actions).toEqual(['pay']);
    expect(failed.newlyPaid).toBe(false);
    expect(world.productById('keyboard').inStock).toBe(8);
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(0);
    expect(world.customerById('cust-gb').abandonedOrdersCount).toBe(0);
    const paid = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);
    expect(paid.newlyPaid).toBe(true);
    expect(paid.value.status).toBe('confirmed');
    expect(paid.value.paymentStatus).toBe('paid');
    expect(paid.value.actions).toEqual(['refund']);
    expect(world.productById('keyboard').inStock).toBe(8);
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(1);
  });

  it('replays success without a second completed increment', async () => {
    const { world, domain, order } = await placeAda();
    const first = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!first.ok) throw new Error(first.message);
    const replay = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!replay.ok) throw new Error(replay.message);
    expect(replay.newlyPaid).toBe(false);
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(1);
  });

  it('returns the paid order when markPaid loses the race', async () => {
    const { world, domain, order } = await placeAda();
    world.losePaidRace = true;
    const paid = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);
    expect(paid).toMatchObject({ ok: true, newlyPaid: false });
    expect(paid.value.status).toBe('confirmed');
    expect(paid.value.paymentStatus).toBe('paid');
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(0);
  });

  it('refuses pay after the deadline', async () => {
    const { clock, domain, order } = await placeAda();
    clock.advance(10 * 60 * 1000);
    const result = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    expect(result).toMatchObject({ ok: false, code: 'payment_not_allowed' });
  });
});

describe('refundOrder', () => {
  it('refunds a confirmed paid order, restocks, and leaves counters unchanged', async () => {
    const { world, domain, order } = await placeAda();
    const paid = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);
    const refunded = await domain.refundOrder({ orderId: order.id });
    if (!refunded.ok) throw new Error(refunded.message);
    expect(refunded.value.status).toBe('refunded');
    expect(refunded.value.paymentStatus).toBe('refunded');
    expect(refunded.value.actions).toEqual([]);
    expect(world.productById('keyboard').inStock).toBe(10);
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(1);
    expect(world.customerById('cust-gb').abandonedOrdersCount).toBe(0);
    const second = await domain.refundOrder({ orderId: order.id });
    expect(second).toMatchObject({ ok: false, code: 'refund_not_allowed' });
  });

  it('refuses refund of an unpaid order', async () => {
    const { domain, order } = await placeAda();
    const result = await domain.refundOrder({ orderId: order.id });
    expect(result).toMatchObject({ ok: false, code: 'refund_not_allowed' });
  });
});

describe('expireNextDueOrder', () => {
  it('expires an unpaid due order, restocks, and increments abandoned', async () => {
    const { world, clock, domain, order } = await placeAda();
    clock.advance(10 * 60 * 1000);
    const expired = await domain.expireNextDueOrder();
    expect(expired).toEqual({ id: order.id, expired: true });
    const loaded = await domain.getOrder(order.id);
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.value.status).toBe('awaiting_payment');
    expect(loaded.value.paymentStatus).toBe('expired');
    expect(loaded.value.actions).toEqual([]);
    expect(world.productById('keyboard').inStock).toBe(10);
    expect(world.customerById('cust-gb').abandonedOrdersCount).toBe(1);
    expect(world.customerById('cust-gb').completedOrdersCount).toBe(0);
  });

  it('does not expire a paid order', async () => {
    const { world, clock, domain, order } = await placeAda();
    const paid = await domain.payOrder({ orderId: order.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);
    clock.advance(10 * 60 * 1000);
    expect(await domain.expireNextDueOrder()).toBeNull();
    const loaded = await domain.getOrder(order.id);
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.value.paymentStatus).toBe('paid');
    expect(world.productById('keyboard').inStock).toBe(8);
  });

  it('returns skipped when expire does not update, then expires the next due order', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const domain = world.domain(clock, createMailer());
    const first = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!first.ok) throw new Error(first.message);
    const second = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'mouse', quantity: 1 }],
      couponCodes: [],
    });
    if (!second.ok) throw new Error(second.message);
    clock.advance(10 * 60 * 1000);
    world.failExpireOnce = true;
    const skipped = await domain.expireNextDueOrder();
    expect(skipped?.expired).toBe(false);
    expect(skipped?.id).toBeTruthy();
    const expired = await domain.expireNextDueOrder(skipped ? [skipped.id] : []);
    expect(expired?.expired).toBe(true);
    expect(expired?.id).not.toBe(skipped?.id);
    expect(await domain.expireNextDueOrder([skipped?.id ?? '', expired?.id ?? ''])).toBeNull();
  });
});
