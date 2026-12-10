import { HttpException } from '@nestjs/common';
import type { OrderFailure } from '@e-commerce/domain';

type DomainFailure = { code: string; message: string };

type CustomerFailureCode = 'customer_not_found' | 'customer_ambiguous';

const customerStatusByCode: Record<CustomerFailureCode, number> = {
  customer_not_found: 422,
  customer_ambiguous: 422,
};

const orderStatusByCode: Record<OrderFailure['code'], number> = {
  customer_not_found: 422,
  customer_ambiguous: 422,
  product_not_priced: 422,
  coupon_invalid: 422,
  product_not_found: 404,
  order_not_found: 404,
  insufficient_stock: 409,
  payment_not_allowed: 409,
  refund_not_allowed: 409,
  idempotency_conflict: 409,
  rates_unavailable: 503,
};

export type DomainScope = 'customer' | 'order';

const statusByScope: Record<DomainScope, Record<string, number>> = {
  customer: customerStatusByCode,
  order: orderStatusByCode,
};

export class DomainException extends HttpException {
  constructor(scope: DomainScope, failure: DomainFailure) {
    const status = statusByScope[scope][failure.code] ?? 500;
    super({ code: failure.code, message: failure.message }, status);
  }
}
