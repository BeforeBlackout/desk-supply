import { describe, expect, it } from 'vitest';
import { createDomain } from '../src/create-domain.js';
import { assessmentWorld, createClock } from './helpers/fakes.js';

describe('rate refresh', () => {
  it('stores successful FX and VAT values', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const ports = world.ports(clock);
    const domain = createDomain({
      ...ports,
      fxSource: {
        async quote(input) {
          return { ok: true, base: input.base, quote: input.quote, rate: '1.2000000000' };
        },
      },
      vatSource: {
        async rate(input) {
          return { ok: true, country: input.country, vatRatePercent: 21 };
        },
      },
    });
    await domain.refreshFx();
    await domain.refreshVat();
    expect(world.fx.get('GBP:EUR')).toEqual({ rate: '1.2000000000', lastOutcome: 'ok' });
    expect(world.vat.get('GB')).toEqual({ vatRatePercent: 21, lastOutcome: 'ok' });
  });

  it('keeps the last stored numbers on rate_limited and down', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const ports = world.ports(clock);
    const domain = createDomain({
      ...ports,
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
    });
    await domain.refreshFx();
    await domain.refreshVat();
    expect(world.fx.get('GBP:EUR')).toEqual({ rate: '1.1700000000', lastOutcome: 'rate_limited' });
    expect(world.fx.get('EUR:GBP')).toEqual({ rate: '0.8547008547', lastOutcome: 'rate_limited' });
    expect(world.vat.get('GB')).toEqual({ vatRatePercent: 20, lastOutcome: 'down' });
    expect(world.vat.get('IE')).toEqual({ vatRatePercent: 23, lastOutcome: 'down' });
  });
});
