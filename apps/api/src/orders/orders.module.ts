import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module.js';
import { CustomersController } from './customers.controller.js';
import { OrderEvents } from './order-events.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [DomainModule],
  controllers: [OrdersController, CustomersController],
  providers: [OrdersService, OrderEvents],
})
export class OrdersModule {}
