import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module.js';
import { CustomersController } from './customers.controller.js';
import { CustomersService } from './customers.service.js';

@Module({
  imports: [DomainModule],
  controllers: [CustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
