const SCALE = 10_000_000_000n;

export function roundHalfAway(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return remainder * 2n >= denominator ? quotient + 1n : quotient;
}

export function percentOf(amount: number, percent: number): number {
  if (amount <= 0 || percent <= 0) return 0;
  return Number(roundHalfAway(BigInt(amount) * BigInt(percent), 100n));
}

function rateScale(rate: string, pair: string): bigint {
  const match = /^(\d+)\.(\d{10})$/.exec(rate);
  if (!match) {
    throw new Error(`FX quote ${pair} is not a scale-10 decimal.`);
  }
  return BigInt(match[1] + match[2]);
}

export function convertMinor(source: number, rate: string, pair: string): number {
  const product = BigInt(source) * rateScale(rate, pair);
  return Number(roundHalfAway(product, SCALE));
}
