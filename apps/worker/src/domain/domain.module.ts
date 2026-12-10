import { createDbClock, createRatesStore, prisma } from '@e-commerce/data';
import { createDomain, type DomainServices } from '@e-commerce/domain';
import { quoteFx, vatRate } from '@e-commerce/simulated';
import { Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';

export const DOMAIN = Symbol('DOMAIN');

const rates = createRatesStore(prisma);

@Injectable()
class PrismaShutdown implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await prisma.$disconnect();
  }
}

@Module({
  providers: [
    PrismaShutdown,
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
          clock: createDbClock(prisma),
        }),
    },
  ],
  exports: [DOMAIN],
})
export class DomainModule {}
