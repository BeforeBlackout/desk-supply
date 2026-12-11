import { createDomain } from '../../src/create-domain.js';
import type { CatalogProductRecord } from '../../src/ports/catalog.js';
import type { ConfirmationPayload, Mailer } from '../../src/ports/mailer.js';
import type {
  CustomerRecord,
  NewOrder,
  OrderableProduct,
  Orders,
  PendingConfirmation,
  StoredOrder,
} from '../../src/ports/orders.js';
import type {
  Clock,
  DeliveryCountryCode,
  FxQuoteResult,
  OrderCurrencyCode,
  RateFailureReason,
  VatRateResult,
} from '../../src/ports/rates.js';

export type MemoryCustomer = CustomerRecord & {
  completedOrdersCount: number;
  abandonedOrdersCount: number;
};

export type MemoryProduct = OrderableProduct & {
  shortDescription: string;
};

export type MemoryFx = {
  rate: string;
  lastOutcome: 'ok' | RateFailureReason;
};

export type MemoryVat = {
  vatRatePercent: number;
  lastOutcome: 'ok' | RateFailureReason;
};

export type MemoryMailer = Mailer & {
  sends: Array<{ orderId: string; attemptCount: number }>;
};

export function createClock(iso = '2026-06-01T12:00:00.000Z'): Clock & {
  set(date: Date): void;
  advance(ms: number): void;
} {
  let now = new Date(iso);
  return {
    now: async () => now,
    set(date) {
      now = date;
    },
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

export function pairKey(base: OrderCurrencyCode, quote: OrderCurrencyCode): string {
  return `${base}:${quote}`;
}

export function createMailer(options?: { failWhen: (attemptCount: number) => boolean }): MemoryMailer {
  const failWhen = options?.failWhen ?? ((attemptCount) => attemptCount === 0);
  const sends: MemoryMailer['sends'] = [];
  return {
    sends,
    async send(input) {
      sends.push({ orderId: input.orderId, attemptCount: input.attemptCount });
      if (failWhen(input.attemptCount)) {
        return { ok: false, message: 'The confirmation email could not be sent.' };
      }
      return { ok: true };
    },
  };
}

export class MemoryWorld {
  readonly customers = new Map<string, MemoryCustomer>();
  readonly products = new Map<string, MemoryProduct>();
  readonly fx = new Map<string, MemoryFx>();
  readonly vat = new Map<DeliveryCountryCode, MemoryVat>();
  readonly orders = new Map<string, StoredOrder & { customerId: string }>();
  readonly outbox = new Map<
    string,
    {
      orderId: string;
      attemptCount: number;
      status: 'pending' | 'sent' | 'failed';
      payload: unknown;
      lastError: string | null;
      claimedAt: Date | null;
      createdAt: Date;
    }
  >();
  nextOrderId = 1;
  claimedDue = new Set<string>();
  failExpireOnce = false;
  losePaidRace = false;

  addCustomer(customer: MemoryCustomer): MemoryCustomer {
    this.customers.set(customer.id, customer);
    return customer;
  }

  addProduct(product: MemoryProduct): MemoryProduct {
    this.products.set(product.id, product);
    return product;
  }

  setFx(base: OrderCurrencyCode, quote: OrderCurrencyCode, rate: string): void {
    this.fx.set(pairKey(base, quote), { rate, lastOutcome: 'ok' });
  }

  setVat(country: DeliveryCountryCode, vatRatePercent: number): void {
    this.vat.set(country, { vatRatePercent, lastOutcome: 'ok' });
  }

  customerById(id: string): MemoryCustomer {
    const customer = this.customers.get(id);
    if (!customer) throw new Error(`Customer ${id} is missing.`);
    return customer;
  }

  productById(id: string): MemoryProduct {
    const product = this.products.get(id);
    if (!product) throw new Error(`Product ${id} is missing.`);
    return product;
  }

  ports(clock: Clock, mailer?: Mailer) {
    return memoryPorts(this, clock, mailer);
  }

  domain(clock: Clock, mailer?: Mailer) {
    return createDomain(this.ports(clock, mailer));
  }
}

function memoryPorts(world: MemoryWorld, clock: Clock, mailer?: Mailer) {
  const idempotency = new Map<string, string>();
  const orders: Orders = {
    async insert(input: NewOrder): Promise<StoredOrder> {
      if (input.idempotencyKey && idempotency.has(input.idempotencyKey)) {
        throw Object.assign(new Error('Unique constraint failed'), {
          code: 'P2002',
          meta: { target: ['idempotencyKey'], modelName: 'Order' },
        });
      }
      const id = `ord-${world.nextOrderId}`;
      world.nextOrderId += 1;
      if (input.idempotencyKey) idempotency.set(input.idempotencyKey, id);
      const stored: StoredOrder & { customerId: string } = {
        id,
        customerId: input.customerId,
        customerEmail: input.customerEmail,
        customerName: input.customerName,
        status: 'awaiting_payment',
        paymentStatus: 'pending',
        currency: input.currency,
        deliveryCountry: input.deliveryCountry,
        fxRate: input.fxRate,
        vatRatePercent: input.vatRatePercent,
        coupons: input.coupons,
        discountTotalMinor: input.discountTotalMinor,
        vatTotalMinor: input.vatTotalMinor,
        totalPayableMinor: input.totalPayableMinor,
        createdAt: input.createdAt,
        expiresAt: input.expiresAt,
        lines: input.lines,
      };
      world.orders.set(id, stored);
      return stored;
    },
    async find(id) {
      return world.orders.get(id) ?? null;
    },
    async findByIdempotencyKey(key) {
      const id = idempotency.get(key);
      return id ? (world.orders.get(id) ?? null) : null;
    },
    async page(input) {
      let rows = [...world.orders.values()];
      if (input.needle) {
        const needle = input.needle.toLowerCase();
        rows = rows.filter((order) => order.id.toLowerCase().includes(needle));
      }
      if (input.createdFrom) {
        const createdFrom = input.createdFrom;
        rows = rows.filter((order) => order.createdAt >= createdFrom);
      }
      rows.sort((left, right) => {
        const time = right.createdAt.getTime() - left.createdAt.getTime();
        if (time !== 0) return time;
        return right.id.localeCompare(left.id);
      });
      const total = rows.length;
      const isOlder = (order: StoredOrder, createdAt: Date, id: string) =>
        order.createdAt < createdAt || (order.createdAt.getTime() === createdAt.getTime() && order.id < id);
      const isNewer = (order: StoredOrder, createdAt: Date, id: string) =>
        order.createdAt > createdAt || (order.createdAt.getTime() === createdAt.getTime() && order.id > id);
      if (!input.cursor || input.cursor.direction === 'next') {
        const filtered = input.cursor
          ? rows.filter((order) => isOlder(order, input.cursor!.createdAt, input.cursor!.id))
          : rows;
        return {
          rows: filtered.slice(0, input.limit),
          total,
          hasNext: filtered.length > input.limit,
          hasPrevious: input.cursor != null,
        };
      }
      const newer = rows.filter((order) => isNewer(order, input.cursor.createdAt, input.cursor.id));
      const closest = [...newer].reverse().slice(0, input.limit).reverse();
      return {
        rows: closest,
        total,
        hasNext: true,
        hasPrevious: newer.length > input.limit,
      };
    },
    async markPaid(id, now) {
      const order = world.orders.get(id);
      if (!order) return null;
      if (world.losePaidRace) {
        world.losePaidRace = false;
        order.status = 'confirmed';
        order.paymentStatus = 'paid';
        return null;
      }
      if (
        order.status !== 'awaiting_payment' ||
        (order.paymentStatus !== 'pending' && order.paymentStatus !== 'failed') ||
        order.expiresAt <= now
      ) {
        return null;
      }
      order.status = 'confirmed';
      order.paymentStatus = 'paid';
      world.customerById(order.customerId).completedOrdersCount += 1;
      return order;
    },
    async markFailed(id, now) {
      const order = world.orders.get(id);
      if (!order) return null;
      if (
        order.status !== 'awaiting_payment' ||
        (order.paymentStatus !== 'pending' && order.paymentStatus !== 'failed') ||
        order.expiresAt <= now
      ) {
        return null;
      }
      order.paymentStatus = 'failed';
      return order;
    },
    async markRefunded(id) {
      const order = world.orders.get(id);
      if (!order) return null;
      if (order.status !== 'confirmed' || order.paymentStatus !== 'paid') return null;
      order.status = 'refunded';
      order.paymentStatus = 'refunded';
      restock(world, order);
      return order;
    },
    async claimDue(now, exceptOrderIds = []) {
      const skip = new Set(exceptOrderIds);
      const due = [...world.orders.values()]
        .filter(
          (order) =>
            order.status === 'awaiting_payment' &&
            (order.paymentStatus === 'pending' || order.paymentStatus === 'failed') &&
            order.expiresAt <= now &&
            !skip.has(order.id) &&
            !world.claimedDue.has(order.id),
        )
        .sort((left, right) => {
          const byTime = left.expiresAt.getTime() - right.expiresAt.getTime();
          if (byTime !== 0) return byTime;
          return left.id.localeCompare(right.id);
        });
      const next = due[0];
      if (!next) return null;
      world.claimedDue.add(next.id);
      return next.id;
    },
    async expire(id) {
      if (world.failExpireOnce) {
        world.failExpireOnce = false;
        return false;
      }
      const order = world.orders.get(id);
      if (!order) return false;
      if (
        order.status !== 'awaiting_payment' ||
        (order.paymentStatus !== 'pending' && order.paymentStatus !== 'failed')
      ) {
        return false;
      }
      order.paymentStatus = 'expired';
      restock(world, order);
      world.customerById(order.customerId).abandonedOrdersCount += 1;
      return true;
    },
    async claimPendingConfirmation(exceptOrderIds, claimableAt) {
      const skip = new Set(exceptOrderIds);
      const pending = [...world.outbox.values()]
        .filter(
          (row) =>
            row.status === 'pending' &&
            !skip.has(row.orderId) &&
            (row.claimedAt === null || row.claimedAt.getTime() <= claimableAt.getTime()),
        )
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime() || left.orderId.localeCompare(right.orderId));
      const row = pending[0];
      if (!row) return null;
      return {
        orderId: row.orderId,
        attemptCount: row.attemptCount,
        payload: row.payload,
        lastError: row.lastError,
      } satisfies PendingConfirmation;
    },
    async claimPaidOrderWithoutConfirmation(exceptOrderIds) {
      const skip = new Set(exceptOrderIds);
      const unpaidMail = [...world.orders.values()]
        .filter(
          (order) =>
            order.status === 'confirmed' &&
            order.paymentStatus === 'paid' &&
            !world.outbox.has(order.id) &&
            !skip.has(order.id),
        )
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id));
      return unpaidMail[0] ?? null;
    },
    async insertConfirmation(input: { orderId: string; payload: ConfirmationPayload; claimedAt: Date }) {
      world.outbox.set(input.orderId, {
        orderId: input.orderId,
        attemptCount: 1,
        status: 'pending',
        payload: input.payload,
        lastError: null,
        claimedAt: input.claimedAt,
        createdAt: input.claimedAt,
      });
    },
    async leaseConfirmation(input) {
      const row = world.outbox.get(input.orderId);
      if (!row) throw new Error(`Outbox row ${input.orderId} is missing.`);
      row.attemptCount += 1;
      row.claimedAt = input.claimedAt;
      return row.attemptCount;
    },
    async recordConfirmationAttempt(input) {
      const row = world.outbox.get(input.orderId);
      if (!row) return;
      row.status = input.status;
      row.attemptCount = input.attemptCount;
      row.lastError = input.lastError;
      row.claimedAt = null;
    },
  };

  return {
    clock,
    mailer,
    customers: {
      async findByEmail(email: string) {
        return [...world.customers.values()].filter((customer) => customer.email === email);
      },
    },
    orderProducts: {
      async findByIds(ids: string[]) {
        return ids.flatMap((id) => {
          const product = world.products.get(id);
          return product ? [product] : [];
        });
      },
    },
    products: {
      async list(): Promise<CatalogProductRecord[]> {
        return [...world.products.values()].map((product) => ({
          id: product.id,
          name: product.name,
          shortDescription: product.shortDescription,
          category: product.category,
          gbpMinor: product.gbpMinor,
          eurMinor: product.eurMinor,
        }));
      },
    },
    fxQuotes: {
      async find(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode }) {
        return world.fx.get(pairKey(input.base, input.quote))?.rate ?? null;
      },
    },
    vatRates: {
      async find(country: DeliveryCountryCode) {
        return world.vat.get(country)?.vatRatePercent ?? null;
      },
    },
    stock: {
      async decrement(input: { productId: string; quantity: number }) {
        const product = world.products.get(input.productId);
        if (!product) return false;
        if (!product.allowSellingWhenOutOfStock && product.inStock < input.quantity) return false;
        product.inStock -= input.quantity;
        return true;
      },
    },
    orders,
    fxStore: {
      async lock() {},
      async recordSuccess(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode; rate: string }) {
        world.fx.set(pairKey(input.base, input.quote), { rate: input.rate, lastOutcome: 'ok' });
      },
      async recordFailure(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode; reason: RateFailureReason }) {
        const existing = world.fx.get(pairKey(input.base, input.quote));
        if (existing) existing.lastOutcome = input.reason;
      },
    },
    vatStore: {
      async lock() {},
      async recordSuccess(input: { country: DeliveryCountryCode; vatRatePercent: number }) {
        world.vat.set(input.country, { vatRatePercent: input.vatRatePercent, lastOutcome: 'ok' });
      },
      async recordFailure(input: { country: DeliveryCountryCode; reason: RateFailureReason }) {
        const existing = world.vat.get(input.country);
        if (existing) existing.lastOutcome = input.reason;
      },
    },
    fxSource: {
      quote: async (): Promise<FxQuoteResult> => ({ ok: false, reason: 'down' }),
    },
    vatSource: {
      rate: async (): Promise<VatRateResult> => ({ ok: false, reason: 'down' }),
    },
  };
}

function restock(world: MemoryWorld, order: StoredOrder): void {
  const lines = [...order.lines].sort((left, right) => left.productId.localeCompare(right.productId));
  for (const line of lines) {
    world.productById(line.productId).inStock += line.quantity;
  }
}

export function assessmentWorld(): MemoryWorld {
  const world = new MemoryWorld();
  world.addCustomer({
    id: 'cust-gb',
    name: 'GB shopper',
    email: 'ada@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [
      { code: 'FURN10', expired: false, discountPercentage: 10, category: 'furniture' },
      { code: 'ALL15', expired: false, discountPercentage: 15, category: null },
      { code: 'GONE20', expired: true, discountPercentage: 20, category: 'electronics' },
    ],
  });
  world.addCustomer({
    id: 'cust-ie',
    name: 'IE shopper',
    email: 'caoimhe@example.com',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [{ code: 'ELEC5', expired: false, discountPercentage: 5, category: 'electronics' }],
  });
  world.addCustomer({
    id: 'cust-dup-a',
    name: 'Duplicate shopper A',
    email: 'dup@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [],
  });
  world.addCustomer({
    id: 'cust-dup-b',
    name: 'Duplicate shopper B',
    email: 'dup@example.com',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [],
  });
  world.addProduct({
    id: 'keyboard',
    name: 'Compact keyboard',
    shortDescription: 'A compact keyboard for a small desk.',
    category: 'electronics',
    gbpMinor: 4800,
    eurMinor: 5600,
    inStock: 10,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'stand',
    name: 'Laptop stand',
    shortDescription: 'A laptop stand that lifts the screen.',
    category: 'furniture',
    gbpMinor: 3200,
    eurMinor: 3800,
    inStock: 10,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'mouse',
    name: 'Wireless mouse',
    shortDescription: 'A wireless mouse for everyday work.',
    category: 'electronics',
    gbpMinor: 2400,
    eurMinor: 2800,
    inStock: 10,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'gbp-lamp',
    name: 'Desk lamp',
    shortDescription: 'A desk lamp priced in pounds only.',
    category: 'furniture',
    gbpMinor: 2200,
    eurMinor: null,
    inStock: 4,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'eur-cable',
    name: 'Charging cable',
    shortDescription: 'A charging cable priced in euros only.',
    category: 'electronics',
    gbpMinor: null,
    eurMinor: 1500,
    inStock: 4,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'unpriced',
    name: 'Unpriced sample',
    shortDescription: 'A sample with no stored price.',
    category: 'electronics',
    gbpMinor: null,
    eurMinor: null,
    inStock: 2,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'oversell-clip',
    name: 'Cable clip',
    shortDescription: 'A cable clip that can sell with no stock.',
    category: null,
    gbpMinor: 500,
    eurMinor: 600,
    inStock: 0,
    allowSellingWhenOutOfStock: true,
  });
  world.addProduct({
    id: 'sold-out-chair',
    name: 'Spare chair',
    shortDescription: 'A spare chair with no stock.',
    category: 'furniture',
    gbpMinor: 9000,
    eurMinor: 10500,
    inStock: 0,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'last-unit',
    name: 'Last notebook',
    shortDescription: 'A notebook with one unit left.',
    category: 'electronics',
    gbpMinor: 1200,
    eurMinor: 1400,
    inStock: 1,
    allowSellingWhenOutOfStock: false,
  });
  world.addProduct({
    id: 'task-lamp',
    name: 'Adjustable task lamp',
    shortDescription: 'A task lamp with a tilting head.',
    category: 'lighting',
    gbpMinor: 3400,
    eurMinor: 4000,
    inStock: 8,
    allowSellingWhenOutOfStock: false,
  });
  world.setFx('GBP', 'EUR', '1.1700000000');
  world.setFx('EUR', 'GBP', '0.8547008547');
  world.setVat('GB', 20);
  world.setVat('IE', 23);
  return world;
}
