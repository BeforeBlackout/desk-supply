import { describe, expect, it } from 'vitest';
import { createDomain } from '../src/create-domain.js';
import type { RateSession } from '../src/ports/index.js';
import { assessmentWorld, createClock, pairKey } from './helpers/fakes.js';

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

  it('locks each pair and country before the source, inside one transaction', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const ports = world.ports(clock);
    const trace: string[] = [];
    const sessions: number[] = [];
    const fxStore = {
      async lock(input: { base: string; quote: string }) {
        trace.push(`lock:${input.base}${input.quote}`);
      },
      async recordSuccess(input: { base: 'GBP' | 'EUR'; quote: 'GBP' | 'EUR'; rate: string }) {
        trace.push(`write:${input.base}${input.quote}`);
        world.fx.set(pairKey(input.base, input.quote), { rate: input.rate, lastOutcome: 'ok' });
      },
      async recordFailure() {
        trace.push('fx-fail');
      },
    };
    const vatStore = {
      async lock(input: { country: string }) {
        trace.push(`lock:${input.country}`);
      },
      async recordSuccess(input: { country: 'GB' | 'IE'; vatRatePercent: number }) {
        trace.push(`write:${input.country}`);
        world.vat.set(input.country, { vatRatePercent: input.vatRatePercent, lastOutcome: 'ok' });
      },
      async recordFailure() {
        trace.push('vat-fail');
      },
    };
    const domain = createDomain({
      ...ports,
      fxStore,
      vatStore,
      fxSource: {
        async quote(input) {
          trace.push(`quote:${input.base}${input.quote}`);
          return { ok: true, base: input.base, quote: input.quote, rate: '1.2000000000' };
        },
      },
      vatSource: {
        async rate(input) {
          trace.push(`rate:${input.country}`);
          return { ok: true, country: input.country, vatRatePercent: 21 };
        },
      },
      isolateRateRefresh: async (work) => {
        sessions.push(sessions.length + 1);
        return work({ fxStore, vatStore, clock } satisfies RateSession);
      },
    });
    await domain.refreshFx();
    await domain.refreshVat();
    expect(sessions).toEqual([1, 2, 3, 4]);
    expect(trace).toEqual([
      'lock:GBPEUR',
      'quote:GBPEUR',
      'write:GBPEUR',
      'lock:EURGBP',
      'quote:EURGBP',
      'write:EURGBP',
      'lock:GB',
      'rate:GB',
      'write:GB',
      'lock:IE',
      'rate:IE',
      'write:IE',
    ]);
  });

  it('writes nothing for a pair when that refresh throws, and stops the rest of the refresh', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const ports = world.ports(clock);
    const quotes: string[] = [];
    const fxSnap = () => new Map([...world.fx].map(([key, value]) => [key, { ...value }]));
    const fxStore = {
      async lock() {},
      async recordSuccess(input: { base: 'GBP' | 'EUR'; quote: 'GBP' | 'EUR'; rate: string }) {
        world.fx.set(pairKey(input.base, input.quote), { rate: input.rate, lastOutcome: 'ok' as const });
        throw new Error('write failed');
      },
      async recordFailure() {},
    };
    const vatStore = ports.vatStore;
    const domain = createDomain({
      ...ports,
      fxStore,
      vatStore,
      fxSource: {
        async quote(input) {
          quotes.push(`${input.base}${input.quote}`);
          return { ok: true, base: input.base, quote: input.quote, rate: '9.0000000000' };
        },
      },
      isolateRateRefresh: async (work) => {
        const before = fxSnap();
        try {
          return await work({ fxStore, vatStore, clock });
        } catch (error) {
          world.fx.clear();
          for (const [key, value] of before) world.fx.set(key, value);
          throw error;
        }
      },
    });
    await expect(domain.refreshFx()).rejects.toThrow('write failed');
    expect(quotes).toEqual(['GBPEUR']);
    expect(world.fx.get('GBP:EUR')).toEqual({ rate: '1.1700000000', lastOutcome: 'ok' });
    expect(world.fx.get('EUR:GBP')).toEqual({ rate: '0.8547008547', lastOutcome: 'ok' });
  });
});
