import { Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DomainModule } from './domain/domain.module.js';
import { HealthModule } from './health/health.module.js';
import { OrdersModule } from './orders/orders.module.js';

@Module({
  imports: [DomainModule, CatalogModule, CustomersModule, OrdersModule, HealthModule],
})
export class AppModule {}
