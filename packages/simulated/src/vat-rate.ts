import { resolveMode, waitForRoundTrip, type RateMode } from './mode.js';

export type CountryCode = 'GB' | 'IE';

const VAT_RATES: Record<CountryCode, number> = {
  GB: 20,
  IE: 23,
};

export type VatRateResult =
  | { ok: true; country: CountryCode; vatRatePercent: number }
  | { ok: false; reason: 'rate_limited' | 'down' };

export async function vatRate(input: {
  country: CountryCode;
  mode?: RateMode;
}): Promise<VatRateResult> {
  const mode = resolveMode(input.mode, 'RATES_VAT');
  if (!(input.country in VAT_RATES)) {
    throw new Error(`Unsupported VAT country: ${input.country}`);
  }

  await waitForRoundTrip();

  if (mode === '429') {
    return { ok: false, reason: 'rate_limited' };
  }
  if (mode === 'down') {
    return { ok: false, reason: 'down' };
  }
  return {
    ok: true,
    country: input.country,
    vatRatePercent: VAT_RATES[input.country],
  };
}
