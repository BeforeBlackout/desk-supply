import { prisma } from '@e-commerce/data';
import { createDomain, type DomainServices } from '@e-commerce/domain';
import { quoteFx, vatRate } from '@e-commerce/simulated';
import { Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createRateSession } from '../rates/rate-session.js';

export const DOMAIN = Symbol('DOMAIN');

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
          isolateRateRefresh: createRateSession(prisma),
        }),
    },
  ],
  exports: [DOMAIN],
})
export class DomainModule {}
