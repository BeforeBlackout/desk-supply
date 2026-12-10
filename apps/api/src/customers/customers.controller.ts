import { Controller, Get, Query } from '@nestjs/common';
import { CustomerQuery } from '@e-commerce/data';

import { CustomersService } from './customers.service.js';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  find(@Query() query: CustomerQuery) {
    return this.customers.findCustomer(query.email);
  }
}
