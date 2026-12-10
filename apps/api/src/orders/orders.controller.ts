import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CreateOrderInput, OrdersQuery, PayOrderInput } from '@e-commerce/data';
import { decodeOrderCursor, encodeOrderCursor } from './order-cursor.js';
import { OrdersService } from './orders.service.js';

function idempotencyKey(header: string | undefined): string {
  const key = header?.trim() ?? '';
  if (key.length === 0 || key.length > 200) {
    throw new BadRequestException({
      code: 'invalid_idempotency_key',
      message: 'An idempotency key is required.',
    });
  }
  return key;
}

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('quote')
  quote(@Body() body: CreateOrderInput) {
    return this.orders.quote(body);
  }

  @Post()
  @HttpCode(201)
  place(@Body() body: CreateOrderInput, @Headers('idempotency-key') key?: string) {
    return this.orders.place(body, idempotencyKey(key));
  }

  @Get()
  async list(@Query() query: OrdersQuery) {
    const page = await this.orders.list({
      q: query.q,
      range: query.range,
      cursor: query.cursor ? decodeOrderCursor(query.cursor) : undefined,
    });
    return {
      orders: page.orders,
      total: page.total,
      limit: page.limit,
      nextCursor: encodeOrderCursor(page.nextCursor),
      previousCursor: encodeOrderCursor(page.previousCursor),
    };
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
  refund(@Param('id') id: string) {
    return this.orders.refund(id);
  }
}
