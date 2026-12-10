import { PrismaClient } from "@prisma/client";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/ecommerce_test?schema=public";

const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

async function main() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "PaymentAttempt", "EmailOutbox", "OrderLine", "OrderAppliedCoupon", "Order" CASCADE',
  );
  const now = new Date();
  await prisma.order.create({
    data: {
      customerId: "cust-gb",
      customerName: "GB shopper",
      customerEmail: "ada@example.com",
      status: "awaiting_payment",
      paymentStatus: "pending",
      currency: "GBP",
      deliveryCountry: "GB",
      vatRatePercent: 20,
      discountTotalMinor: 0,
      vatTotalMinor: 960,
      totalPayableMinor: 5760,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      lines: {
        create: [
          {
            position: 0,
            productId: "keyboard",
            productName: "Compact keyboard",
            category: "electronics",
            quantity: 1,
            unitNetMinor: 4800,
            discountMinor: 0,
            vatMinor: 960,
            lineTotalMinor: 5760,
            converted: false,
          },
        ],
      },
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
