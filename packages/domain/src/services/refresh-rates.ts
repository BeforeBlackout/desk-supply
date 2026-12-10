import type {
  Clock,
  DeliveryCountryCode,
  DomainPorts,
  FxStore,
  FxSource,
  OrderCurrencyCode,
  RateFailureReason,
  VatSource,
  VatStore,
} from '../ports/index.js';

const FX_PAIRS: Array<{ base: OrderCurrencyCode; quote: OrderCurrencyCode }> = [
  { base: 'GBP', quote: 'EUR' },
  { base: 'EUR', quote: 'GBP' },
];

const VAT_COUNTRIES: DeliveryCountryCode[] = ['GB', 'IE'];

function required<T>(value: T | undefined, name: string): T {
  if (value === undefined) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

function failureMessage(service: 'FX' | 'VAT', reason: RateFailureReason): string {
  if (reason === 'rate_limited') {
    return `The ${service} service returned 429.`;
  }
  return `The ${service} service was down.`;
}

async function refreshPair(
  fxSource: FxSource,
  fxStore: FxStore,
  clock: Clock,
  pair: { base: OrderCurrencyCode; quote: OrderCurrencyCode },
): Promise<void> {
  const result = await fxSource.quote(pair);
  const at = await clock.now();
  if (result.ok) {
    await fxStore.recordSuccess({
      base: pair.base,
      quote: pair.quote,
      rate: result.rate,
      at,
    });
    return;
  }
  await fxStore.recordFailure({
    base: pair.base,
    quote: pair.quote,
    reason: result.reason,
    lastError: failureMessage('FX', result.reason),
    at,
  });
}

async function refreshCountry(
  vatSource: VatSource,
  vatStore: VatStore,
  clock: Clock,
  country: DeliveryCountryCode,
): Promise<void> {
  const result = await vatSource.rate({ country });
  const at = await clock.now();
  if (result.ok) {
    await vatStore.recordSuccess({
      country,
      vatRatePercent: result.vatRatePercent,
      at,
    });
    return;
  }
  await vatStore.recordFailure({
    country,
    reason: result.reason,
    lastError: failureMessage('VAT', result.reason),
    at,
  });
}

export function createRefreshServices(ports: DomainPorts): {
  refreshFx(): Promise<void>;
  refreshVat(): Promise<void>;
} {
  return {
    async refreshFx() {
      const fxSource = required(ports.fxSource, 'FX source');
      const fxStore = required(ports.fxStore, 'FX store');
      const clock = required(ports.clock, 'clock');
      for (const pair of FX_PAIRS) {
        await refreshPair(fxSource, fxStore, clock, pair);
      }
    },
    async refreshVat() {
      const vatSource = required(ports.vatSource, 'VAT source');
      const vatStore = required(ports.vatStore, 'VAT store');
      const clock = required(ports.clock, 'clock');
      for (const country of VAT_COUNTRIES) {
        await refreshCountry(vatSource, vatStore, clock, country);
      }
    },
  };
}
