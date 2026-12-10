import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DomainModule } from './domain/domain.module.js';
import { OrderEmailService } from './orders/order-email.service.js';
import { OrderExpiryService } from './orders/order-expiry.service.js';
import { RatesRefreshService } from './rates/rates-refresh.service.js';

@Module({
  imports: [ScheduleModule.forRoot(), DomainModule],
  providers: [RatesRefreshService, OrderExpiryService, OrderEmailService],
})
export class AppModule {}
