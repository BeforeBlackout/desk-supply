import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock } from './helpers/fakes.js';

const adaLines = [
  { productId: 'keyboard', quantity: 1 },
  { productId: 'stand', quantity: 1 },
];

describe('quote and create pricing', () => {
  it('applies coupons in order on matching lines then VAT', async () => {
    const domain = assessmentWorld().domain(createClock());
    const quoted = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: adaLines,
      couponCodes: ['FURN10', 'ALL15'],
    });
    if (!quoted.ok) throw new Error(quoted.message);
    expect(quoted.value.fxRate).toBeNull();
    expect(quoted.value.vatRatePercent).toBe(20);
    expect(quoted.value.coupons).toEqual([
      { code: 'FURN10', discountPercentage: 10, category: 'furniture' },
      { code: 'ALL15', discountPercentage: 15, category: null },
    ]);
    const stand = quoted.value.lines.find((line) => line.productId === 'stand');
    const keyboard = quoted.value.lines.find((line) => line.productId === 'keyboard');
    expect(stand?.discountMinor).toBe(320 + 432);
    expect(keyboard?.discountMinor).toBe(720);
    expect(quoted.value.discountTotalMinor).toBe(1472);
    expect(quoted.value.vatTotalMinor).toBe(1306);
    expect(quoted.value.totalPayableMinor).toBe(7834);
  });

  it('converts a line and snapshots the FX rate used', async () => {
    const domain = assessmentWorld().domain(createClock());
    const quoted = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'eur-cable', quantity: 1 }],
      couponCodes: [],
    });
    if (!quoted.ok) throw new Error(quoted.message);
    expect(quoted.value.fxRate).toBe('0.8547008547');
    expect(quoted.value.lines[0]?.unitNetMinor).toBe(1282);
    expect(quoted.value.lines[0]?.converted).toBe(true);
  });

  it('stores a null FX rate when no line was converted', async () => {
    const domain = assessmentWorld().domain(createClock());
    const created = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!created.ok) throw new Error(created.message);
    expect(created.value.fxRate).toBeNull();
    expect(created.value.status).toBe('awaiting_payment');
    expect(created.value.paymentStatus).toBe('pending');
    expect(created.value.actions).toEqual(['pay']);
    expect(created.value.expiresAt.getTime() - created.value.createdAt.getTime()).toBe(10 * 60 * 1000);
  });

  it('discounts a lighting line only with a null-category coupon', async () => {
    const domain = assessmentWorld().domain(createClock());
    const furn = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'task-lamp', quantity: 1 }],
      couponCodes: ['FURN10'],
    });
    expect(furn.ok).toBe(false);
    if (furn.ok) throw new Error('expected coupon_invalid');
    expect(furn.code).toBe('coupon_invalid');
    const all = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'task-lamp', quantity: 1 }],
      couponCodes: ['ALL15'],
    });
    if (!all.ok) throw new Error(all.message);
    expect(all.value.discountTotalMinor).toBe(510);
  });

  it('zeroes a line covered by a 100% coupon and charges only the other lines', async () => {
    const world = assessmentWorld();
    world.customerById('cust-gb').coupons.push({
      code: 'FULL',
      expired: false,
      discountPercentage: 100,
      category: 'furniture',
    });
    const domain = world.domain(createClock());
    const quoted = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [
        { productId: 'keyboard', quantity: 1 },
        { productId: 'stand', quantity: 1 },
      ],
      couponCodes: ['FULL'],
    });
    if (!quoted.ok) throw new Error(quoted.message);
    const stand = quoted.value.lines.find((line) => line.productId === 'stand');
    const keyboard = quoted.value.lines.find((line) => line.productId === 'keyboard');
    expect(stand?.discountMinor).toBe(3200);
    expect(stand?.vatMinor).toBe(0);
    expect(stand?.lineTotalMinor).toBe(0);
    expect(keyboard?.lineTotalMinor).toBe(5760);
    expect(quoted.value.totalPayableMinor).toBe(5760);

    const only = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'stand', quantity: 1 }],
      couponCodes: ['FULL'],
    });
    if (!only.ok) throw new Error(only.message);
    expect(only.value.lines[0]?.vatMinor).toBe(0);
    expect(only.value.lines[0]?.lineTotalMinor).toBe(0);
    expect(only.value.totalPayableMinor).toBe(0);
  });

  it('quotes without reserving stock', async () => {
    const world = assessmentWorld();
    const domain = world.domain(createClock());
    const quoted = await domain.quoteOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'last-unit', quantity: 1 }],
      couponCodes: [],
    });
    expect(quoted.ok).toBe(true);
    expect(world.productById('last-unit').inStock).toBe(1);
  });

  it('creates with IE VAT for the Irish customer', async () => {
    const domain = assessmentWorld().domain(createClock());
    const quoted = await domain.quoteOrder({
      email: 'caoimhe@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!quoted.ok) throw new Error(quoted.message);
    expect(quoted.value.currency).toBe('EUR');
    expect(quoted.value.deliveryCountry).toBe('IE');
    expect(quoted.value.vatRatePercent).toBe(23);
    expect(quoted.value.vatTotalMinor).toBe(1288);
  });
});
