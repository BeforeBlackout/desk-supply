import { resolveMode, waitForRoundTrip, type RateMode } from './mode.js';

export type CurrencyCode = 'GBP' | 'EUR';

const FX_RATES: Record<string, string> = {
  'GBP:EUR': '1.1700000000',
  'EUR:GBP': '0.8547008547',
};

export type FxQuoteResult =
  | { ok: true; base: CurrencyCode; quote: CurrencyCode; rate: string }
  | { ok: false; reason: 'rate_limited' | 'down' };

export async function quoteFx(input: {
  base: CurrencyCode;
  quote: CurrencyCode;
  mode?: RateMode;
}): Promise<FxQuoteResult> {
  const mode = resolveMode(input.mode, 'RATES_FX');
  const rate = FX_RATES[`${input.base}:${input.quote}`];
  if (rate === undefined) {
    throw new Error(`Unsupported FX pair: ${input.base}/${input.quote}`);
  }

  await waitForRoundTrip();

  if (mode === '429') {
    return { ok: false, reason: 'rate_limited' };
  }
  if (mode === 'down') {
    return { ok: false, reason: 'down' };
  }
  return { ok: true, base: input.base, quote: input.quote, rate };
}
