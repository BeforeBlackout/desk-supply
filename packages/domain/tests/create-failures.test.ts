import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock } from './helpers/fakes.js';

describe('createOrder failure codes', () => {
  it('returns customer_not_found', async () => {
    const result = await assessmentWorld()
      .domain(createClock())
      .createOrder({ email: 'nobody@example.com', lines: [{ productId: 'keyboard', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'customer_not_found' });
  });

  it('returns customer_ambiguous', async () => {
    const result = await assessmentWorld()
      .domain(createClock())
      .createOrder({ email: 'dup@example.com', lines: [{ productId: 'keyboard', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'customer_ambiguous' });
  });

  it('returns product_not_found', async () => {
    const result = await assessmentWorld()
      .domain(createClock())
      .createOrder({ email: 'ada@example.com', lines: [{ productId: 'missing', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'product_not_found' });
  });

  it('returns product_not_priced', async () => {
    const result = await assessmentWorld()
      .domain(createClock())
      .createOrder({ email: 'ada@example.com', lines: [{ productId: 'unpriced', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'product_not_priced' });
  });

  it('returns rates_unavailable when VAT is missing', async () => {
    const world = assessmentWorld();
    world.vat.delete('GB');
    const result = await world
      .domain(createClock())
      .createOrder({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'rates_unavailable' });
  });

  it('returns rates_unavailable when a converted line has no FX quote', async () => {
    const world = assessmentWorld();
    world.fx.delete('EUR:GBP');
    const result = await world
      .domain(createClock())
      .createOrder({ email: 'ada@example.com', lines: [{ productId: 'eur-cable', quantity: 1 }], couponCodes: [] });
    expect(result).toMatchObject({ ok: false, code: 'rates_unavailable' });
  });

  it('does not require an unused FX quote', async () => {
    const world = assessmentWorld();
    world.fx.delete('EUR:GBP');
    const result = await world
      .domain(createClock())
      .createOrder({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 1 }], couponCodes: [] });
    expect(result.ok).toBe(true);
  });

  it('rejects a missing, expired, foreign, repeated, or no-match coupon', async () => {
    const domain = assessmentWorld().domain(createClock());
    const missing = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: ['NOPE'],
    });
    expect(missing).toMatchObject({ ok: false, code: 'coupon_invalid' });
    const expired = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: ['GONE20'],
    });
    expect(expired).toMatchObject({ ok: false, code: 'coupon_invalid' });
    const foreign = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: ['ELEC5'],
    });
    expect(foreign).toMatchObject({ ok: false, code: 'coupon_invalid' });
    const repeated = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'stand', quantity: 1 }],
      couponCodes: ['FURN10', 'FURN10'],
    });
    expect(repeated).toMatchObject({ ok: false, code: 'coupon_invalid' });
    const noMatch = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: ['FURN10'],
    });
    expect(noMatch).toMatchObject({ ok: false, code: 'coupon_invalid' });
  });

  it('returns insufficient_stock unless oversell is allowed', async () => {
    const domain = assessmentWorld().domain(createClock());
    const chair = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'sold-out-chair', quantity: 1 }],
      couponCodes: [],
    });
    expect(chair).toMatchObject({ ok: false, code: 'insufficient_stock' });
    const clip = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'oversell-clip', quantity: 2 }],
      couponCodes: [],
    });
    expect(clip.ok).toBe(true);
  });
});
