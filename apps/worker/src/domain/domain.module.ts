import { createRatesStore, prisma } from '@e-commerce/data';
import { createDomain, type DomainServices } from '@e-commerce/domain';
import { quoteFx, vatRate } from '@e-commerce/simulated';
import { Module } from '@nestjs/common';

export const DOMAIN = Symbol('DOMAIN');

const rates = createRatesStore(prisma);

@Module({
  providers: [
    {
      provide: DOMAIN,
      useFactory: (): DomainServices =>
        createDomain({
          fxSource: {
            quote: (input) => quoteFx({ base: input.base, quote: input.quote }),
          },
          vatSource: {
            rate: (input) => vatRate({ country: input.country }),
          },
          fxStore: rates.fx,
          vatStore: rates.vat,
          clock: { now: () => new Date() },
        }),
    },
  ],
  exports: [DOMAIN],
})
export class DomainModule {}
