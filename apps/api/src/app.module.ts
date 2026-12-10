import { Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { DomainModule } from './domain/domain.module.js';
import { OrdersModule } from './orders/orders.module.js';

@Module({
  imports: [DomainModule, CatalogModule, OrdersModule],
})
export class AppModule {}
