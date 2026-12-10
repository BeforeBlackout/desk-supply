import { HttpException } from '@nestjs/common';
import type { OrderFailure } from '@e-commerce/domain';

const statusByCode: Record<OrderFailure['code'], number> = {
  customer_not_found: 422,
  customer_ambiguous: 422,
  product_not_priced: 422,
  coupon_invalid: 422,
  product_not_found: 404,
  order_not_found: 404,
  insufficient_stock: 409,
  payment_not_allowed: 409,
  refund_not_allowed: 409,
  rates_unavailable: 503,
};

export class OrderRollback extends Error {
  constructor(readonly failure: OrderFailure) {
    super(failure.message);
  }
}

export function orderHttpException(failure: OrderFailure): HttpException {
  return new HttpException({ code: failure.code, message: failure.message }, statusByCode[failure.code]);
}
