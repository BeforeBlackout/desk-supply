import { createCatalogStore, createDbClock, createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain, type DomainServices } from '@e-commerce/domain';
import { Module } from '@nestjs/common';

export const DOMAIN = Symbol('DOMAIN');

const catalog = createCatalogStore(prisma);
const orders = createOrderPorts(prisma);

@Module({
  providers: [
    {
      provide: DOMAIN,
      useFactory: (): DomainServices =>
        createDomain({
          products: catalog,
          fxQuotes: orders.fxQuotes,
          customers: orders.customers,
          orderProducts: orders.orderProducts,
          vatRates: orders.vatRates,
          orders: orders.orders,
          clock: createDbClock(prisma),
        }),
    },
  ],
  exports: [DOMAIN],
})
export class DomainModule {}
