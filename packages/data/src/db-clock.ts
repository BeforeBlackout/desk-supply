import type { Prisma, PrismaClient } from "@prisma/client";

type Queryable = PrismaClient | Prisma.TransactionClient;

export type DbClock = {
  now(): Promise<Date>;
};

export function createDbClock(client: Queryable): DbClock {
  return {
    async now() {
      const rows = await client.$queryRaw<Array<{ now: Date }>>`SELECT now() AS now`;
      const row = rows[0];
      if (!row) throw new Error("Postgres did not return now().");
      return row.now;
    },
  };
}
