import { createDbClock, createRatesStore, type PrismaClient } from '@e-commerce/data';
import type { RateRefreshIsolate } from '@e-commerce/domain';

export function createRateSession(client: PrismaClient): RateRefreshIsolate {
  return (work) =>
    client.$transaction(async (tx) => {
      const rates = createRatesStore(tx);
      return work({
        fxStore: rates.fx,
        vatStore: rates.vat,
        clock: createDbClock(tx),
      });
    });
}
