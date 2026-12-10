import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [DomainModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
