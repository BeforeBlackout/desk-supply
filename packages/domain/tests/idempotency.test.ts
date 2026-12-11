import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock } from './helpers/fakes.js';

const request = {
  email: 'ada@example.com',
  lines: [{ productId: 'keyboard', quantity: 1 }],
  couponCodes: [] as string[],
  idempotencyKey: 'same-key',
};

describe('idempotent create', () => {
  it('returns the original order and does not reserve stock again', async () => {
    const world = assessmentWorld();
    const domain = world.domain(createClock());
    const first = await domain.createOrder(request);
    if (!first.ok) throw new Error(first.message);
    const second = await domain.createOrder(request);
    if (!second.ok) throw new Error(second.message);
    expect(second.value.id).toBe(first.value.id);
    expect(world.productById('keyboard').inStock).toBe(9);

    const conflict = await domain.createOrder({
      ...request,
      lines: [{ productId: 'mouse', quantity: 1 }],
    });
    expect(conflict).toMatchObject({ ok: false, code: 'idempotency_conflict' });
    expect(world.productById('mouse').inStock).toBe(10);

    const swappedCoupons = await domain.createOrder({
      ...request,
      lines: [{ productId: 'stand', quantity: 1 }],
      couponCodes: ['FURN10', 'ALL15'],
      idempotencyKey: 'coupon-key',
    });
    if (!swappedCoupons.ok) throw new Error(swappedCoupons.message);
    const couponConflict = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'stand', quantity: 1 }],
      couponCodes: ['ALL15', 'FURN10'],
      idempotencyKey: 'coupon-key',
    });
    expect(couponConflict).toMatchObject({ ok: false, code: 'idempotency_conflict' });
    expect(world.productById('stand').inStock).toBe(9);
  });

  it('keeps the key free when the create stores nothing', async () => {
    const world = assessmentWorld();
    const domain = world.domain(createClock());
    const blocked = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'sold-out-chair', quantity: 1 }],
      couponCodes: [],
      idempotencyKey: 'retry-key',
    });
    expect(blocked).toMatchObject({ ok: false, code: 'insufficient_stock' });
    const created = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
      idempotencyKey: 'retry-key',
    });
    if (!created.ok) throw new Error(created.message);
    expect(world.productById('keyboard').inStock).toBe(9);
    expect(world.orders.size).toBe(1);
  });

  it('stores nothing when the key is omitted', async () => {
    const world = assessmentWorld();
    const domain = world.domain(createClock());
    const created = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!created.ok) throw new Error(created.message);
    const again = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!again.ok) throw new Error(again.message);
    expect(again.value.id).not.toBe(created.value.id);
    expect(world.productById('keyboard').inStock).toBe(8);
  });
});

describe('replayIdempotentOrder', () => {
  it('returns the stored order when the key and body match', async () => {
    const domain = assessmentWorld().domain(createClock());
    const created = await domain.createOrder(request);
    if (!created.ok) throw new Error(created.message);
    const replay = await domain.replayIdempotentOrder(request);
    if (!replay.ok) throw new Error(replay.message);
    expect(replay.value.id).toBe(created.value.id);
  });

  it('returns order_not_found when the key is not stored', async () => {
    const domain = assessmentWorld().domain(createClock());
    const replay = await domain.replayIdempotentOrder(request);
    expect(replay).toMatchObject({ ok: false, code: 'order_not_found' });
  });

  it('returns idempotency_conflict when the stored body differs', async () => {
    const domain = assessmentWorld().domain(createClock());
    const created = await domain.createOrder(request);
    if (!created.ok) throw new Error(created.message);
    const replay = await domain.replayIdempotentOrder({
      ...request,
      lines: [{ productId: 'mouse', quantity: 1 }],
    });
    expect(replay).toMatchObject({
      ok: false,
      code: 'idempotency_conflict',
      message: 'This idempotency key was already used for a different order.',
    });
    expect(created.ok).toBe(true);
  });
});
