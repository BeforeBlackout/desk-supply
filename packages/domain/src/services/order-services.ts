import { otherCurrency } from '../currency.js';
import type { DomainPorts } from '../ports/index.js';
import type { ConfirmationPayload, MailerResult } from '../ports/mailer.js';
import type {
  ConfirmationAttempt,
  CustomerRecord,
  OrderFailure,
  OrderView,
  Result,
  PendingConfirmation,
  RequestedLine,
  StoredOrder,
} from '../ports/orders.js';
import { required } from '../utils.js';
import { buildPlan, inspectLines, type PreparedOrder } from './price-order.js';

const TEN_MINUTES_MS = 10 * 60 * 1000;
const CONFIRMATION_LEASE_MS = 2 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;

export type OrderRequest = {
  email: string;
  lines: RequestedLine[];
  couponCodes: string[];
  idempotencyKey?: string;
};

export type ReplayOrderRequest = OrderRequest & { idempotencyKey: string };

export type OrderListRange = 'all' | '30d' | '6m';

export type OrderListCursor = {
  createdAt: Date;
  id: string;
  direction: 'next' | 'prev';
};

export type OrderListInput = {
  q?: string;
  range?: OrderListRange;
  cursor?: OrderListCursor;
};

export type OrderListPage = {
  orders: OrderView[];
  total: number;
  limit: number;
  nextCursor: OrderListCursor | null;
  previousCursor: OrderListCursor | null;
};

function fail(code: OrderFailure['code'], message: string): OrderFailure {
  return { ok: false, code, message };
}

export type PayOrderResult = { ok: true; value: OrderView; newlyPaid: boolean } | OrderFailure;

export const MAX_CONFIRMATION_ATTEMPTS = 3;

export type ConfirmationDelivery = {
  orderId: string;
  status: 'pending' | 'sent' | 'failed';
};

export type ConfirmationClaimOptions = {
  allowPending: boolean;
};

export type ConfirmationClaim =
  | {
      terminal: false;
      kind: 'pending' | 'discovery';
      orderId: string;
      attemptCount: number;
      payload: ConfirmationPayload;
    }
  | {
      terminal: true;
      kind: 'pending';
      orderId: string;
      status: 'failed';
    };

export type ConfirmationFinish = {
  orderId: string;
  attemptCount: number;
  result: MailerResult;
};

export type ExpireResult = {
  id: string;
  expired: boolean;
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

function sameRequest(order: StoredOrder, input: OrderRequest): boolean {
  if (order.customerEmail !== input.email) return false;
  const stored = [...order.lines].sort((left, right) => left.position - right.position);
  if (stored.length !== input.lines.length) return false;
  const linesMatch = stored.every(
    (line, index) => line.productId === input.lines[index]?.productId && line.quantity === input.lines[index]?.quantity,
  );
  if (!linesMatch) return false;
  const codes = order.coupons.map((coupon) => coupon.code);
  if (codes.length !== input.couponCodes.length) return false;
  return codes.every((code, index) => code === input.couponCodes[index]);
}

function needleOf(q: string | undefined): string | null {
  const needle = q?.trim().replace(/^#/, '').trim().toLowerCase() ?? '';
  return needle.length === 0 ? null : needle;
}

function rangeStart(range: OrderListRange | undefined, now: Date): Date | null {
  if (!range || range === 'all') return null;
  if (range === '30d') return new Date(now.getTime() - 30 * DAY_MS);
  const start = new Date(now);
  start.setMonth(start.getMonth() - 6);
  return start;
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

const UNREADABLE_CONFIRMATION = 'Confirmation payload is unreadable.';

function readPayload(value: unknown): ConfirmationPayload {
  if (!isRecord(value) || !Array.isArray(value.lines)) {
    throw new Error(UNREADABLE_CONFIRMATION);
  }
  if (value.currency !== 'GBP' && value.currency !== 'EUR') {
    throw new Error(UNREADABLE_CONFIRMATION);
  }
  if (value.deliveryCountry !== 'GB' && value.deliveryCountry !== 'IE') {
    throw new Error(UNREADABLE_CONFIRMATION);
  }
  if (
    typeof value.orderId !== 'string' ||
    typeof value.customerEmail !== 'string' ||
    typeof value.customerName !== 'string' ||
    !isMinor(value.discountTotalMinor) ||
    !isMinor(value.vatTotalMinor) ||
    !isMinor(value.totalPayableMinor)
  ) {
    throw new Error(UNREADABLE_CONFIRMATION);
  }
  const lines = value.lines.map((line) => {
    if (!isRecord(line) || typeof line.productName !== 'string' || !isMinor(line.quantity) || !isMinor(line.lineTotalMinor)) {
      throw new Error(UNREADABLE_CONFIRMATION);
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

const SPENT_CONFIRMATION = 'This confirmation already used its send attempts.';

async function failConfirmation(
  orders: { recordConfirmationAttempt(input: ConfirmationAttempt): Promise<void> },
  input: { orderId: string; attemptCount: number; lastError: string },
): Promise<ConfirmationClaim> {
  await orders.recordConfirmationAttempt({
    orderId: input.orderId,
    status: 'failed',
    attemptCount: input.attemptCount,
    lastError: input.lastError,
    sentAt: null,
    claimedAt: null,
  });
  return { terminal: true, kind: 'pending', orderId: input.orderId, status: 'failed' };
}

async function claimPendingRow(
  orders: {
    recordConfirmationAttempt(input: ConfirmationAttempt): Promise<void>;
    leaseConfirmation(input: { orderId: string; claimedAt: Date }): Promise<number>;
  },
  claim: PendingConfirmation,
  now: Date,
): Promise<ConfirmationClaim> {
  let payload: ConfirmationPayload;
  try {
    payload = readPayload(claim.payload);
  } catch (error) {
    const lastError = error instanceof Error ? error.message : UNREADABLE_CONFIRMATION;
    return failConfirmation(orders, { orderId: claim.orderId, attemptCount: claim.attemptCount, lastError });
  }
  if (claim.attemptCount >= MAX_CONFIRMATION_ATTEMPTS) {
    return failConfirmation(orders, {
      orderId: claim.orderId,
      attemptCount: claim.attemptCount,
      lastError: claim.lastError ?? SPENT_CONFIRMATION,
    });
  }
  const attemptCount = await orders.leaseConfirmation({ orderId: claim.orderId, claimedAt: now });
  return { terminal: false, kind: 'pending', orderId: claim.orderId, attemptCount, payload };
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
  findCustomer(email: string): Promise<Result<CustomerRecord>>;
  quoteOrder(input: OrderRequest): Promise<Result<PreparedOrder>>;
  createOrder(input: OrderRequest): Promise<Result<OrderView>>;
  listOrders(input?: OrderListInput): Promise<OrderListPage>;
  replayIdempotentOrder(input: ReplayOrderRequest): Promise<Result<OrderView>>;
  getOrder(id: string): Promise<Result<OrderView>>;
  payOrder(input: { orderId: string; outcome: 'success' | 'failure' }): Promise<PayOrderResult>;
  refundOrder(input: { orderId: string }): Promise<Result<OrderView>>;
  expireNextDueOrder(exceptOrderIds?: string[]): Promise<ExpireResult | null>;
  claimNextConfirmation(exceptOrderIds?: string[], options?: ConfirmationClaimOptions): Promise<ConfirmationClaim | null>;
  finishConfirmation(input: ConfirmationFinish): Promise<ConfirmationDelivery>;
} {
  return {
    async findCustomer(email) {
      return resolveCustomer(ports, email);
    },

    async quoteOrder(input) {
      return prepare(ports, input);
    },

    async createOrder(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      if (input.idempotencyKey) {
        const existing = await orders.findByIdempotencyKey(input.idempotencyKey);
        if (existing) {
          if (!sameRequest(existing, input)) {
            return fail('idempotency_conflict', 'This idempotency key was already used for a different order.');
          }
          return { ok: true, value: present(existing, await clock.now()) };
        }
      }
      const prepared = await prepare(ports, input);
      if (!prepared.ok) return prepared;
      const stock = required(ports.stock, 'stock');
      const reserved = [...prepared.value.lines].sort((left, right) => left.productId.localeCompare(right.productId));
      for (const line of reserved) {
        const ok = await stock.decrement({ productId: line.productId, quantity: line.quantity });
        if (!ok) return fail('insufficient_stock', `Not enough stock for ${line.productName}.`);
      }
      const createdAt = await clock.now();
      const { customer, ...priced } = prepared.value;
      const stored = await orders.insert({
        ...priced,
        customerId: customer.id,
        customerEmail: customer.email,
        customerName: customer.name,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + TEN_MINUTES_MS),
        idempotencyKey: input.idempotencyKey ?? null,
      });
      return { ok: true, value: present(stored, createdAt) };
    },

    async listOrders(input = {}) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = await clock.now();
      const page = await orders.page({
        needle: needleOf(input.q),
        createdFrom: rangeStart(input.range, now),
        cursor: input.cursor ?? null,
        limit: PAGE_SIZE,
      });
      const first = page.rows[0];
      const last = page.rows[page.rows.length - 1];
      return {
        orders: page.rows.map((order) => present(order, now)),
        total: page.total,
        limit: PAGE_SIZE,
        nextCursor:
          page.hasNext && last ? { createdAt: last.createdAt, id: last.id, direction: 'next' as const } : null,
        previousCursor:
          page.hasPrevious && first ? { createdAt: first.createdAt, id: first.id, direction: 'prev' as const } : null,
      };
    },

    async replayIdempotentOrder(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const existing = await orders.findByIdempotencyKey(input.idempotencyKey);
      if (!existing) return fail('order_not_found', 'This order was not found.');
      if (!sameRequest(existing, input)) {
        return fail('idempotency_conflict', 'This idempotency key was already used for a different order.');
      }
      return { ok: true, value: present(existing, await clock.now()) };
    },

    async getOrder(id) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const order = await orders.find(id);
      if (!order) return fail('order_not_found', 'This order was not found.');
      return { ok: true, value: present(order, await clock.now()) };
    },

    async payOrder(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = await clock.now();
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
      const now = await clock.now();
      const existing = await orders.find(input.orderId);
      if (!existing) return fail('order_not_found', 'This order was not found.');
      if (!alreadyPaid(existing)) return fail('refund_not_allowed', 'This order cannot be refunded.');
      const stored = await orders.markRefunded(input.orderId);
      if (!stored) return fail('refund_not_allowed', 'This order cannot be refunded.');
      return { ok: true, value: present(stored, now) };
    },

    async expireNextDueOrder(exceptOrderIds = []) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const id = await orders.claimDue(await clock.now(), exceptOrderIds);
      if (!id) return null;
      const expired = await orders.expire(id);
      return { id, expired };
    },

    async claimNextConfirmation(exceptOrderIds = [], options = { allowPending: true }) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      const now = await clock.now();
      if (options.allowPending) {
        const pending = await orders.claimPendingConfirmation(
          exceptOrderIds,
          new Date(now.getTime() - CONFIRMATION_LEASE_MS),
        );
        if (pending) return claimPendingRow(orders, pending, now);
      }
      const order = await orders.claimPaidOrderWithoutConfirmation(exceptOrderIds);
      if (!order) return null;
      const payload = confirmationPayload(order);
      await orders.insertConfirmation({ orderId: order.id, payload, claimedAt: now });
      return { terminal: false, kind: 'discovery', orderId: order.id, attemptCount: 1, payload };
    },

    async finishConfirmation(input) {
      const orders = required(ports.orders, 'orders');
      const clock = required(ports.clock, 'clock');
      if (input.result.ok) {
        await orders.recordConfirmationAttempt({
          orderId: input.orderId,
          status: 'sent',
          attemptCount: input.attemptCount,
          lastError: null,
          sentAt: await clock.now(),
          claimedAt: null,
        });
        return { orderId: input.orderId, status: 'sent' };
      }
      const status = input.attemptCount >= MAX_CONFIRMATION_ATTEMPTS ? 'failed' : 'pending';
      await orders.recordConfirmationAttempt({
        orderId: input.orderId,
        status,
        attemptCount: input.attemptCount,
        lastError: input.result.message,
        sentAt: null,
        claimedAt: null,
      });
      return { orderId: input.orderId, status };
    },
  };
}
