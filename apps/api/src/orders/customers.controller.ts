import { Controller, Get, Query } from '@nestjs/common';
import { CustomerQuery } from '@e-commerce/data';
import { OrdersService } from './orders.service.js';

@Controller('customers')
export class CustomersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  find(@Query() query: CustomerQuery) {
    return this.orders.findCustomer(query.email);
  }
}
