import type { DomainPorts } from '../ports/index.js';
import type { ConfirmationPayload } from '../ports/mailer.js';
import type {
  ConfirmationAttempt,
  CustomerRecord,
  OrderFailure,
  OrderResult,
  OrderView,
  PendingConfirmation,
  RequestedLine,
  StoredOrder,
} from '../ports/orders.js';
import type { OrderCurrencyCode } from '../ports/rates.js';
import { buildPlan, inspectLines, type PreparedOrder } from './price-order.js';

const TEN_MINUTES_MS = 10 * 60 * 1000;

export type OrderRequest = {
  email: string;
  lines: RequestedLine[];
  couponCodes: string[];
};

function required<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new Error(`${name} is not configured`);
  return value;
}

function fail(code: OrderFailure['code'], message: string): OrderFailure {
  return { ok: false, code, message };
}

function otherCurrency(currency: OrderCurrencyCode): OrderCurrencyCode {
  return currency === 'GBP' ? 'EUR' : 'GBP';
}

export type PayOrderResult = { ok: true; value: OrderView; newlyPaid: boolean } | OrderFailure;

export type ConfirmationDelivery = {
  orderId: string;
  status: 'pending' | 'sent';
};

function alreadyPaid(order: StoredOrder): boolean {
  return order.status === 'confirmed' && order.paymentStatus === 'paid';
}

export function payActions(order: StoredOrder, now: Date): OrderView['actions'] {
  const payable =
    order.status === 'awaiting_payment' &&
    (order.paymentStatus === 'pending' || order.paymentStatus === 'failed') &&
    order.expiresAt > now;
  return payable ? ['pay'] : [];
}

function present(order: StoredOrder, now: Date): OrderView {
  const payable = payActions(order, now);
  if (payable.length > 0) return { ...order, actions: payable };
  if (alreadyPaid(order)) return { ...order, actions: ['refund'] };
  return { ...order, actions: [] };
}

function confirmationPayload(order: StoredOrder): ConfirmationPayload {
  return {
    orderId: order.id,
    customerEmail: order.customerEmail,
    customerName: order.customerName,
    currency: order.currency,
    deliveryCountry: order.deliveryCountry,
    discountTotalMinor: order.discountTotalMinor,
    vatTotalMinor: order.vatTotalMinor,
    totalPayableMinor: order.totalPayableMinor,
    lines: order.lines.map((line) => ({
      productName: line.productName,
      quantity: line.quantity,
      lineTotalMinor: line.lineTotalMinor,
    })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMinor(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function readPayload(value: unknown): ConfirmationPayload {
  if (!isRecord(value) || !Array.isArray(value.lines)) {
    throw new Error('Confirmation payload is unreadable.');
  }
  if (value.currency !== 'GBP' && value.currency !== 'EUR') {
    throw new Error('Confirmation payload is unreadable.');
  }
  if (value.deliveryCountry !== 'GB' && value.deliveryCountry !== 'IE') {
    throw new Error('Confirmation payload is unreadable.');
  }
  if (
    typeof value.orderId !== 'string' ||
    typeof value.customerEmail !== 'string' ||
    typeof value.customerName !== 'string' ||
    !isMinor(value.discountTotalMinor) ||
    !isMinor(value.vatTotalMinor) ||
    !isMinor(value.totalPayableMinor)
  ) {
    throw new Error('Confirmation payload is unreadable.');
  }
  const lines = value.lines.map((line) => {
    if (!isRecord(line) || typeof line.productName !== 'string' || !isMinor(line.quantity) || !isMinor(line.lineTotalMinor)) {
      throw new Error('Confirmation payload is unreadable.');
    }
    return {
      productName: line.productName,
      quantity: line.quantity,
      lineTotalMinor: line.lineTotalMinor,
    };
  });
  return {
    orderId: value.orderId,
    customerEmail: value.customerEmail,
    customerName: value.customerName,
    currency: value.currency,
    deliveryCountry: value.deliveryCountry,
    discountTotalMinor: value.discountTotalMinor,
    vatTotalMinor: value.vatTotalMinor,
    totalPayableMinor: value.totalPayableMinor,
    lines,
  };
}

async function recordDelivery(
  orders: { recordConfirmationAttempt(input: ConfirmationAttempt): Promise<void> },
  sentAt: Date | null,
  input: { orderId: string; attemptCount: number; ok: true } | { orderId: string; attemptCount: number; ok: false; message: string },
): Promise<ConfirmationDelivery> {
  const nextCount = input.attemptCount + 1;
  if (input.ok) {
    await orders.recordConfirmationAttempt({
      orderId: input.orderId,
      status: 'sent',
      attemptCount: nextCount,
      lastError: null,
      sentAt,
    });
    return { orderId: input.orderId, status: 'sent' };
  }
  await orders.recordConfirmationAttempt({
    orderId: input.orderId,
    status: 'pending',
    attemptCount: nextCount,
    lastError: input.message,
    sentAt: null,
  });
  return { orderId: input.orderId, status: 'pending' };
}

async function deliverClaim(
  ports: DomainPorts,
  claim: PendingConfirmation,
): Promise<ConfirmationDelivery> {
  const orders = required(ports.orders, 'orders');
  const mailer = required(ports.mailer, 'mailer');
  const clock = required(ports.clock, 'clock');
  const payload = readPayload(claim.payload);
  const result = await mailer.send({
    orderId: claim.orderId,
    attemptCount: claim.attemptCount,
    payload,
  });
  return recordDelivery(orders, result.ok ? clock.now() : null, {
    orderId: claim.orderId,
    attemptCount: claim.attemptCount,
    ...result,
  });
}

async function resolveCustomer(
  ports: DomainPorts,
  email: string,
): Promise<{ ok: true; value: CustomerRecord } | OrderFailure> {
  const customers = required(ports.customers, 'customers');
  const matches = await customers.findByEmail(email);
  if (matches.length === 0) return fail('customer_not_found', 'No customer has this email.');
  if (matches.length > 1) return fail('customer_ambiguous', 'More than one customer has this email.');
  const customer = matches[0];
  if (!customer) return fail('customer_not_found', 'No customer has this email.');
  return { ok: true, value: customer };
}

async function prepare(ports: DomainPorts, input: OrderRequest) {
  const customerResult = await resolveCustomer(ports, input.email);
  if (!customerResult.ok) return customerResult;
  const productsPort = required(ports.orderProducts, 'order products');
  const products = await productsPort.findByIds(input.lines.map((line) => line.productId));
  const inspected = inspectLines({
    lines: input.lines,
    customer: customerResult.value,
    products,
  });
  if ('code' in inspected) return inspected;

  const vatRates = required(ports.vatRates, 'VAT rates');
  const vatPercent = await vatRates.find(customerResult.value.deliveryCountry);
  if (vatPercent == null) {
    return fail('rates_unavailable', `VAT for ${customerResult.value.deliveryCountry} is not stored.`);
  }

  let fxRate: string | null = null;
  if (inspected.needsRate) {
    const fxQuotes = required(ports.fxQuotes, 'FX quotes');
    const base = otherCurrency(customerResult.value.orderCurrency);
    fxRate = await fxQuotes.find({ base, quote: customerResult.value.orderCurrency });
  }

  return buildPlan({
    lines: input.lines,
    couponCodes: input.couponCodes,
    customer: customerResult.value,
    products,
    vatPercent,
    fxRate,
  });
}

export function createOrderServices(ports: DomainPorts): {
  findCustomer(email: string): Promise<OrderResult<CustomerRecord>>;
  quoteOrder(input: OrderRequest): Promise<OrderResult<PreparedOrder>>;
  createOrder(input: OrderRequest): Promise<OrderResult<OrderView>>;
  listOrders(): Promise<OrderView[]>;
  getOrder(id: string): Promise<OrderResult<OrderView>>;
  payOrder(input: { orderId: string; outcome: 'success' | 'failure' }): Promise<PayOrderResult>;
  refundOrder(input: { orderId: string }): Promise<OrderResult<OrderView>>;
  expireNextDueOrder(): Promise<string | null>;
  deliverNextConfirmation(exceptOrderIds?: string[]): Promise<ConfirmationDelivery | null>;
} {
  return {
    async findCustomer(email) {
      return resolveCustomer(ports, email);
    },

    async quoteOrder(input) {
      return prepare(ports, input);
    },

    async createOrder(input) {
      const prepared = await prepare(ports, input);
      if (!prepared.ok) return prepared;
      const stock = required(ports.stock, 'stock');
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const reserved = [...prepared.value.lines].sort((left, right) => left.productId.localeCompare(right.productId));
      for (const line of reserved) {
        const ok = await stock.decrement({ productId: line.productId, quantity: line.quantity });
        if (!ok) return fail('insufficient_stock', `Not enough stock for ${line.productName}.`);
      }
      const createdAt = clock.now();
      const { customer, ...priced } = prepared.value;
      const stored = await orders.insert({
        ...priced,
        customerId: customer.id,
        customerEmail: customer.email,
        customerName: customer.name,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + TEN_MINUTES_MS),
      });
      return { ok: true, value: present(stored, createdAt) };
    },

    async listOrders() {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = clock.now();
      const rows = await orders.list();
      return rows.map((order) => present(order, now));
    },

    async getOrder(id) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const order = await orders.find(id);
      if (!order) return fail('order_not_found', 'This order was not found.');
      return { ok: true, value: present(order, clock.now()) };
    },

    async payOrder(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = clock.now();
      const existing = await orders.find(input.orderId);
      if (!existing) return fail('order_not_found', 'This order was not found.');
      if (input.outcome === 'success' && alreadyPaid(existing)) {
        return { ok: true, value: present(existing, now), newlyPaid: false };
      }
      if (payActions(existing, now).length === 0) {
        return fail('payment_not_allowed', 'This order cannot be paid.');
      }
      if (input.outcome === 'failure') {
        const stored = await orders.markFailed(input.orderId, now);
        if (!stored) return fail('payment_not_allowed', 'This order cannot be paid.');
        return { ok: true, value: present(stored, now), newlyPaid: false };
      }
      const stored = await orders.markPaid(input.orderId, now);
      if (stored) return { ok: true, value: present(stored, now), newlyPaid: true };
      const current = await orders.find(input.orderId);
      if (current && alreadyPaid(current)) {
        return { ok: true, value: present(current, now), newlyPaid: false };
      }
      return fail('payment_not_allowed', 'This order cannot be paid.');
    },

    async refundOrder(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = clock.now();
      const existing = await orders.find(input.orderId);
      if (!existing) return fail('order_not_found', 'This order was not found.');
      if (!alreadyPaid(existing)) return fail('refund_not_allowed', 'This order cannot be refunded.');
      const stored = await orders.markRefunded(input.orderId);
      if (!stored) return fail('refund_not_allowed', 'This order cannot be refunded.');
      return { ok: true, value: present(stored, now) };
    },

    async expireNextDueOrder() {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const id = await orders.claimDue(clock.now());
      if (!id) return null;
      const expired = await orders.expire(id);
      return expired ? id : null;
    },

    async deliverNextConfirmation(exceptOrderIds = []) {
      const orders = required(ports.orders, 'orders');
      const mailer = required(ports.mailer, 'mailer');
      const clock = required(ports.clock, 'clock');
      const pending = await orders.claimPendingConfirmation(exceptOrderIds);
      if (pending) return deliverClaim(ports, pending);
      const order = await orders.claimPaidOrderWithoutConfirmation(exceptOrderIds);
      if (!order) return null;
      const payload = confirmationPayload(order);
      await orders.insertConfirmation({ orderId: order.id, payload });
      const result = await mailer.send({ orderId: order.id, attemptCount: 0, payload });
      return recordDelivery(orders, result.ok ? clock.now() : null, {
        orderId: order.id,
        attemptCount: 0,
        ...result,
      });
    },
  };
}
