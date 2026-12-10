import { describe, expect, it } from 'vitest';
import { convertMinor, percentOf, roundHalfAway } from '../src/money.js';

describe('roundHalfAway', () => {
  it('leaves an exact quotient', () => {
    expect(roundHalfAway(10n, 2n)).toBe(5n);
  });

  it('rounds a remainder of exactly half away from zero', () => {
    expect(roundHalfAway(15n, 10n)).toBe(2n);
  });

  it('rounds a remainder below half down', () => {
    expect(roundHalfAway(14n, 10n)).toBe(1n);
  });
});

describe('percentOf', () => {
  it('returns 0 for a non-positive amount or percent', () => {
    expect(percentOf(0, 10)).toBe(0);
    expect(percentOf(100, 0)).toBe(0);
  });

  it('rounds half away from zero', () => {
    expect(percentOf(6528, 20)).toBe(1306);
  });
});

describe('convertMinor', () => {
  it('converts EUR to GBP at scale 10', () => {
    expect(convertMinor(1500, '0.8547008547', 'EUR→GBP')).toBe(1282);
  });

  it('converts GBP to EUR at scale 10', () => {
    expect(convertMinor(2200, '1.1700000000', 'GBP→EUR')).toBe(2574);
  });

  it('rejects a rate that is not scale 10', () => {
    expect(() => convertMinor(100, '1.17', 'GBP→EUR')).toThrow(/scale-10/);
  });
});
