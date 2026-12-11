import type {
  Clock,
  DeliveryCountryCode,
  DomainPorts,
  FxStore,
  FxSource,
  OrderCurrencyCode,
  RateFailureReason,
  RateRefreshIsolate,
  RateSession,
  VatSource,
  VatStore,
} from '../ports/index.js';
import { required } from '../utils.js';

const FX_PAIRS: Array<{ base: OrderCurrencyCode; quote: OrderCurrencyCode }> = [
  { base: 'GBP', quote: 'EUR' },
  { base: 'EUR', quote: 'GBP' },
];

const VAT_COUNTRIES: DeliveryCountryCode[] = ['GB', 'IE'];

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

function isolateOf(ports: DomainPorts): RateRefreshIsolate {
  if (ports.isolateRateRefresh) return ports.isolateRateRefresh;
  return (work) => {
    const fxStore = required(ports.fxStore, 'FX store');
    const vatStore = required(ports.vatStore, 'VAT store');
    const clock = required(ports.clock, 'clock');
    return work({ fxStore, vatStore, clock });
  };
}

export function createRefreshServices(ports: DomainPorts): {
  refreshFx(): Promise<void>;
  refreshVat(): Promise<void>;
} {
  const isolate = isolateOf(ports);
  return {
    async refreshFx() {
      const fxSource = required(ports.fxSource, 'FX source');
      for (const pair of FX_PAIRS) {
        await isolate(async (session: RateSession) => {
          await session.fxStore.lock(pair);
          await refreshPair(fxSource, session.fxStore, session.clock, pair);
        });
      }
    },
    async refreshVat() {
      const vatSource = required(ports.vatSource, 'VAT source');
      for (const country of VAT_COUNTRIES) {
        await isolate(async (session: RateSession) => {
          await session.vatStore.lock({ country });
          await refreshCountry(vatSource, session.vatStore, session.clock, country);
        });
      }
    },
  };
}
