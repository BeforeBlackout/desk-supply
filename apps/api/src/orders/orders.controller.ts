import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CreateOrderInput, PayOrderInput, RefundOrderInput } from '@e-commerce/data';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('quote')
  quote(@Body() body: CreateOrderInput) {
    return this.orders.quote(body);
  }

  @Post()
  @HttpCode(201)
  place(@Body() body: CreateOrderInput) {
    return this.orders.place(body);
  }

  @Get()
  list() {
    return this.orders.list().then((orders) => ({ orders }));
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.orders.get(id);
  }

  @Post(':id/payments')
  @HttpCode(201)
  pay(@Param('id') id: string, @Body() body: PayOrderInput) {
    return this.orders.pay(id, body.outcome);
  }

  @Post(':id/refund')
  @HttpCode(200)
  refund(@Param('id') id: string, @Body() _body: RefundOrderInput) {
    return this.orders.refund(id);
  }
}
