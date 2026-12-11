import { Prisma, type PrismaClient, type ProductCategory } from "@prisma/client";
import { DiscountCouponModel } from "./models/discount-coupon-model.js";
import { OrderLineModel } from "./models/order-line-model.js";
import { OrderModel, type AppliedCouponSnapshot } from "./models/order-model.js";
import { PriceListModel } from "./models/price-list-model.js";

export type Db = PrismaClient | Prisma.TransactionClient;

type StoredCoupon = {
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategory | null;
};

type CustomerRecord = {
  id: string;
  name: string;
  email: string;
  deliveryCountry: "GB" | "IE";
  orderCurrency: "GBP" | "EUR";
  coupons: StoredCoupon[];
};

type OrderableProduct = {
  id: string;
  name: string;
  category: ProductCategory | null;
  gbpMinor: number | null;
  eurMinor: number | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
};

type PricedLine = {
  position: number;
  productId: string;
  productName: string;
  category: ProductCategory | null;
  quantity: number;
  unitNetMinor: number;
  discountMinor: number;
  vatMinor: number;
  lineTotalMinor: number;
  converted: boolean;
};

export type StoredOrder = {
  id: string;
  customerEmail: string;
  customerName: string;
  status: "awaiting_payment" | "confirmed" | "refunded";
  paymentStatus: "pending" | "failed" | "paid" | "expired" | "refunded";
  currency: "GBP" | "EUR";
  deliveryCountry: "GB" | "IE";
  fxRate: string | null;
  vatRatePercent: number;
  coupons: AppliedCouponSnapshot[];
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  createdAt: Date;
  expiresAt: Date;
  lines: PricedLine[];
};

type NewOrder = Omit<StoredOrder, "id" | "status" | "paymentStatus"> & {
  customerId: string;
  idempotencyKey?: string | null;
};

type PageCursor = { createdAt: Date; id: string; direction: "next" | "prev" };

const orderInclude = {
  lines: { orderBy: { position: "asc" as const } },
  appliedCoupons: { orderBy: { position: "asc" as const } },
} satisfies Prisma.OrderInclude;

type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function usableMinor(value: number | null): number | null {
  if (value === null || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function toStoredCoupons(
  rows: Array<{
    id: string;
    customerId: string;
    code: string;
    expired: boolean;
    discountPercentage: number;
    category: ProductCategory | null;
  }>,
): StoredCoupon[] {
  const coupons: StoredCoupon[] = [];
  for (const row of rows) {
    const coupon = new DiscountCouponModel(row);
    if (
      !Number.isInteger(coupon.discountPercentage) ||
      coupon.discountPercentage < 0 ||
      coupon.discountPercentage > 100
    ) {
      continue;
    }
    coupons.push({
      code: coupon.code,
      expired: coupon.expired,
      discountPercentage: coupon.discountPercentage,
      category: coupon.category,
    });
  }
  return coupons;
}

function toStored(row: OrderRow): StoredOrder {
  const applied: AppliedCouponSnapshot[] = row.appliedCoupons.map((coupon) => ({
    code: coupon.code,
    discountPercentage: coupon.discountPercentage,
    category: coupon.category,
  }));
  const order = new OrderModel({
    id: row.id,
    customerId: row.customerId,
    status: row.status,
    paymentStatus: row.paymentStatus,
    currency: row.currency,
    deliveryCountry: row.deliveryCountry,
    fxRate: row.fxRate ? row.fxRate.toFixed(10) : null,
    vatRatePercent: row.vatRatePercent,
    appliedCoupons: applied,
    discountTotalMinor: row.discountTotalMinor,
    vatTotalMinor: row.vatTotalMinor,
    totalPayableMinor: row.totalPayableMinor,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
  const lines = row.lines.map(
    (line) =>
      new OrderLineModel({
        id: line.id,
        orderId: line.orderId,
        position: line.position,
        productId: line.productId,
        productName: line.productName,
        category: line.category,
        quantity: line.quantity,
        unitNetMinor: line.unitNetMinor,
        discountMinor: line.discountMinor,
        vatMinor: line.vatMinor,
        lineTotalMinor: line.lineTotalMinor,
        converted: line.converted,
      }),
  );
  return {
    id: order.id,
    customerEmail: row.customerEmail,
    customerName: row.customerName,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    deliveryCountry: order.deliveryCountry,
    fxRate: order.fxRate,
    vatRatePercent: order.vatRatePercent,
    coupons: order.appliedCoupons,
    discountTotalMinor: order.discountTotalMinor,
    vatTotalMinor: order.vatTotalMinor,
    totalPayableMinor: order.totalPayableMinor,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    lines: lines.map((line) => ({
      position: line.position,
      productId: line.productId,
      productName: line.productName,
      category: line.category,
      quantity: line.quantity,
      unitNetMinor: line.unitNetMinor,
      discountMinor: line.discountMinor,
      vatMinor: line.vatMinor,
      lineTotalMinor: line.lineTotalMinor,
      converted: line.converted,
    })),
  };
}

function olderThan(createdAt: Date, id: string): Prisma.OrderWhereInput {
  return {
    OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }],
  };
}

function newerThan(createdAt: Date, id: string): Prisma.OrderWhereInput {
  return {
    OR: [{ createdAt: { gt: createdAt } }, { createdAt, id: { gt: id } }],
  };
}

const payable = {
  status: "awaiting_payment" as const,
  paymentStatus: { in: ["pending" as const, "failed" as const] },
};

export function createOrderPorts(client: Db) {
  return {
    customers: {
      async findByEmail(email: string): Promise<CustomerRecord[]> {
        const rows = await client.customer.findMany({
          where: { email },
          include: { discountCoupons: true },
        });
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          deliveryCountry: row.deliveryCountry,
          orderCurrency: row.orderCurrency,
          coupons: toStoredCoupons(row.discountCoupons),
        }));
      },
    },
    orderProducts: {
      async findByIds(ids: string[]): Promise<OrderableProduct[]> {
        if (ids.length === 0) return [];
        const rows = await client.product.findMany({
          where: { id: { in: ids } },
          include: { priceList: true },
        });
        return rows.map((row) => {
          const prices = row.priceList
            ? new PriceListModel({
                productId: row.priceList.productId,
                gbpMinor: row.priceList.gbpMinor,
                eurMinor: row.priceList.eurMinor,
              })
            : null;
          return {
            id: row.id,
            name: row.name,
            category: row.category,
            gbpMinor: usableMinor(prices?.gbpMinor ?? null),
            eurMinor: usableMinor(prices?.eurMinor ?? null),
            inStock: row.inStock,
            allowSellingWhenOutOfStock: row.allowSellingWhenOutOfStock,
          };
        });
      },
    },
    fxQuotes: {
      async find(input: { base: "GBP" | "EUR"; quote: "GBP" | "EUR" }): Promise<string | null> {
        const row = await client.fxQuote.findUnique({
          where: { base_quote: { base: input.base, quote: input.quote } },
        });
        return row ? row.rate.toFixed(10) : null;
      },
    },
    vatRates: {
      async find(country: "GB" | "IE"): Promise<number | null> {
        const row = await client.vatRate.findUnique({ where: { country } });
        return row?.vatRatePercent ?? null;
      },
    },
    stock: {
      async decrement(input: { productId: string; quantity: number }): Promise<boolean> {
        const result = await client.product.updateMany({
          where: {
            id: input.productId,
            OR: [{ allowSellingWhenOutOfStock: true }, { inStock: { gte: input.quantity } }],
          },
          data: { inStock: { decrement: input.quantity } },
        });
        return result.count === 1;
      },
    },
    orders: {
      async insert(input: NewOrder): Promise<StoredOrder> {
        const row = await client.order.create({
          data: {
            customerId: input.customerId,
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            status: "awaiting_payment",
            paymentStatus: "pending",
            currency: input.currency,
            deliveryCountry: input.deliveryCountry,
            fxRate: input.fxRate,
            vatRatePercent: input.vatRatePercent,
            discountTotalMinor: input.discountTotalMinor,
            vatTotalMinor: input.vatTotalMinor,
            totalPayableMinor: input.totalPayableMinor,
            createdAt: input.createdAt,
            expiresAt: input.expiresAt,
            idempotencyKey: input.idempotencyKey ?? null,
            lines: {
              create: input.lines.map((line) => ({
                position: line.position,
                productId: line.productId,
                productName: line.productName,
                category: line.category,
                quantity: line.quantity,
                unitNetMinor: line.unitNetMinor,
                discountMinor: line.discountMinor,
                vatMinor: line.vatMinor,
                lineTotalMinor: line.lineTotalMinor,
                converted: line.converted,
              })),
            },
            appliedCoupons: {
              create: input.coupons.map((coupon, position) => ({
                position,
                code: coupon.code,
                discountPercentage: coupon.discountPercentage,
                category: coupon.category,
              })),
            },
          },
          include: orderInclude,
        });
        return toStored(row);
      },
      async find(id: string): Promise<StoredOrder | null> {
        const row = await client.order.findUnique({ where: { id }, include: orderInclude });
        return row ? toStored(row) : null;
      },
      async findByIdempotencyKey(key: string): Promise<StoredOrder | null> {
        const row = await client.order.findUnique({ where: { idempotencyKey: key }, include: orderInclude });
        return row ? toStored(row) : null;
      },
      async page(input: {
        needle: string | null;
        createdFrom: Date | null;
        cursor: PageCursor | null;
        limit: number;
      }): Promise<{ rows: StoredOrder[]; total: number; hasNext: boolean; hasPrevious: boolean }> {
        const filters: Prisma.OrderWhereInput[] = [];
        if (input.needle) filters.push({ id: { contains: input.needle, mode: "insensitive" } });
        if (input.createdFrom) filters.push({ createdAt: { gte: input.createdFrom } });
        const where: Prisma.OrderWhereInput = filters.length === 0 ? {} : { AND: filters };
        const total = await client.order.count({ where });
        const newestFirst = [{ createdAt: "desc" as const }, { id: "desc" as const }];
        const oldestFirst = [{ createdAt: "asc" as const }, { id: "asc" as const }];
        if (!input.cursor || input.cursor.direction === "next") {
          const pageWhere: Prisma.OrderWhereInput = input.cursor
            ? { AND: [where, olderThan(input.cursor.createdAt, input.cursor.id)] }
            : where;
          const rows = await client.order.findMany({
            where: pageWhere,
            include: orderInclude,
            orderBy: newestFirst,
            take: input.limit + 1,
          });
          return {
            rows: rows.slice(0, input.limit).map(toStored),
            total,
            hasNext: rows.length > input.limit,
            hasPrevious: input.cursor != null,
          };
        }
        const rows = await client.order.findMany({
          where: { AND: [where, newerThan(input.cursor.createdAt, input.cursor.id)] },
          include: orderInclude,
          orderBy: oldestFirst,
          take: input.limit + 1,
        });
        const adjacent = rows.slice(0, input.limit).reverse();
        return {
          rows: adjacent.map(toStored),
          total,
          hasNext: true,
          hasPrevious: rows.length > input.limit,
        };
      },
      async markPaid(id: string, now: Date): Promise<StoredOrder | null> {
        const existing = await client.order.findUnique({ where: { id }, select: { customerId: true } });
        if (!existing) return null;
        const updated = await client.order.updateMany({
          where: { id, ...payable, expiresAt: { gt: now } },
          data: { status: "confirmed", paymentStatus: "paid" },
        });
        if (updated.count !== 1) return null;
        await client.paymentAttempt.create({ data: { orderId: id, outcome: "success" } });
        await client.customer.update({
          where: { id: existing.customerId },
          data: { completedOrdersCount: { increment: 1 } },
        });
        return this.find(id);
      },
      async markFailed(id: string, now: Date): Promise<StoredOrder | null> {
        const updated = await client.order.updateMany({
          where: { id, ...payable, expiresAt: { gt: now } },
          data: { paymentStatus: "failed" },
        });
        if (updated.count !== 1) return null;
        await client.paymentAttempt.create({ data: { orderId: id, outcome: "failure" } });
        return this.find(id);
      },
      async markRefunded(id: string): Promise<StoredOrder | null> {
        const order = await client.order.findUnique({ where: { id }, include: { lines: true } });
        if (!order) return null;
        const updated = await client.order.updateMany({
          where: { id, status: "confirmed", paymentStatus: "paid" },
          data: { status: "refunded", paymentStatus: "refunded" },
        });
        if (updated.count !== 1) return null;
        const lines = [...order.lines].sort((left, right) => left.productId.localeCompare(right.productId));
        for (const line of lines) {
          await client.product.update({
            where: { id: line.productId },
            data: { inStock: { increment: line.quantity } },
          });
        }
        return this.find(id);
      },
      async claimDue(now: Date, exceptOrderIds: string[] = []): Promise<string | null> {
        const skip = exceptOrderIds.length === 0 ? Prisma.sql`` : Prisma.sql`AND id <> ALL(${exceptOrderIds}::text[])`;
        const rows = await client.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Order"
          WHERE status = 'awaiting_payment'::"OrderStatus"
            AND "paymentStatus" IN ('pending'::"PaymentStatus", 'failed'::"PaymentStatus")
            AND "expiresAt" <= ${now}
          ${skip}
          ORDER BY "expiresAt" ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        `;
        return rows[0]?.id ?? null;
      },
      async expire(id: string): Promise<boolean> {
        const order = await client.order.findUnique({ where: { id }, include: { lines: true } });
        if (!order) return false;
        const updated = await client.order.updateMany({
          where: { id, ...payable },
          data: { paymentStatus: "expired" },
        });
        if (updated.count !== 1) return false;
        const lines = [...order.lines].sort((left, right) => left.productId.localeCompare(right.productId));
        for (const line of lines) {
          await client.product.update({
            where: { id: line.productId },
            data: { inStock: { increment: line.quantity } },
          });
        }
        await client.customer.update({
          where: { id: order.customerId },
          data: { abandonedOrdersCount: { increment: 1 } },
        });
        return true;
      },
      async claimPendingConfirmation(
        exceptOrderIds: string[],
        claimableAt: Date,
      ): Promise<{
        orderId: string;
        attemptCount: number;
        payload: unknown;
        lastError: string | null;
      } | null> {
        const skip = exceptOrderIds.length === 0 ? Prisma.sql`` : Prisma.sql`AND "orderId" <> ALL(${exceptOrderIds}::text[])`;
        const rows = await client.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "EmailOutbox"
          WHERE status = 'pending'::"EmailStatus"
            AND ("claimedAt" IS NULL OR "claimedAt" <= ${claimableAt})
          ${skip}
          ORDER BY "createdAt" ASC, id ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        `;
        const id = rows[0]?.id;
        if (!id) return null;
        const row = await client.emailOutbox.findUnique({ where: { id } });
        if (!row) return null;
        return {
          orderId: row.orderId,
          attemptCount: row.attemptCount,
          payload: row.payload,
          lastError: row.lastError,
        };
      },
      async claimPaidOrderWithoutConfirmation(exceptOrderIds: string[]): Promise<StoredOrder | null> {
        const skip = exceptOrderIds.length === 0 ? Prisma.sql`` : Prisma.sql`AND o.id <> ALL(${exceptOrderIds}::text[])`;
        const rows = await client.$queryRaw<Array<{ id: string }>>`
          SELECT o.id FROM "Order" o
          WHERE o.status = 'confirmed'::"OrderStatus"
            AND o."paymentStatus" = 'paid'::"PaymentStatus"
            AND NOT EXISTS (
              SELECT 1 FROM "EmailOutbox" e WHERE e."orderId" = o.id
            )
            ${skip}
          ORDER BY o."createdAt" ASC, o.id ASC
          LIMIT 1
          FOR UPDATE OF o SKIP LOCKED
        `;
        const id = rows[0]?.id;
        if (!id) return null;
        return this.find(id);
      },
      async insertConfirmation(input: {
        orderId: string;
        payload: {
          orderId: string;
          customerEmail: string;
          customerName: string;
          currency: "GBP" | "EUR";
          deliveryCountry: "GB" | "IE";
          discountTotalMinor: number;
          vatTotalMinor: number;
          totalPayableMinor: number;
          lines: Array<{ productName: string; quantity: number; lineTotalMinor: number }>;
        };
        claimedAt: Date;
      }): Promise<void> {
        await client.emailOutbox.create({
          data: {
            orderId: input.orderId,
            payload: input.payload,
            status: "pending",
            attemptCount: 1,
            claimedAt: input.claimedAt,
          },
        });
      },
      async leaseConfirmation(input: { orderId: string; claimedAt: Date }): Promise<number> {
        const row = await client.emailOutbox.update({
          where: { orderId: input.orderId },
          data: {
            claimedAt: input.claimedAt,
            attemptCount: { increment: 1 },
          },
        });
        return row.attemptCount;
      },
      async recordConfirmationAttempt(input: {
        orderId: string;
        status: "pending" | "sent" | "failed";
        attemptCount: number;
        lastError: string | null;
        sentAt: Date | null;
        claimedAt: null;
      }): Promise<void> {
        await client.emailOutbox.update({
          where: { orderId: input.orderId },
          data: {
            status: input.status,
            attemptCount: input.attemptCount,
            lastError: input.lastError,
            sentAt: input.sentAt,
            claimedAt: null,
          },
        });
      },
    },
  };
}
