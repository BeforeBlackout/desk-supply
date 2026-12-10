import { createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain, type DomainServices } from '@e-commerce/domain';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '../../../..');

export const TEST_DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/ecommerce_test?schema=public';

export type Clock = { now(): Promise<Date> };

export async function resetFixtures(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "PaymentAttempt", "EmailOutbox", "OrderLine", "OrderAppliedCoupon", "Order" CASCADE',
  );
  execSync('pnpm --filter @e-commerce/data exec prisma db seed', {
    cwd: repoRoot,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}

export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}

export function inTransaction<T>(
  clock: Clock,
  run: (domain: DomainServices) => Promise<T>,
  extra: Partial<Parameters<typeof createDomain>[0]> = {},
): Promise<T> {
  return prisma.$transaction((tx) => {
    const domain = createDomain({
      ...createOrderPorts(tx),
      clock,
      ...extra,
    });
    return run(domain);
  });
}

export async function customerCounts(id: string): Promise<{ completed: number; abandoned: number }> {
  const row = await prisma.customer.findUniqueOrThrow({ where: { id } });
  return { completed: row.completedOrdersCount, abandoned: row.abandonedOrdersCount };
}

export async function productStock(id: string): Promise<number> {
  const row = await prisma.product.findUniqueOrThrow({ where: { id } });
  return row.inStock;
}
