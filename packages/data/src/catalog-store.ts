import type { PrismaClient, ProductCategory } from "@prisma/client";

export type StoredCatalogProduct = {
  id: string;
  name: string;
  shortDescription: string;
  category: ProductCategory | null;
  gbpMinor: number | null;
  eurMinor: number | null;
};

function usableMinor(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function parsePriceList(value: unknown): { gbpMinor: number | null; eurMinor: number | null } {
  if (!value || typeof value !== "object") {
    return { gbpMinor: null, eurMinor: null };
  }
  const record = value as { gbpMinor?: unknown; eurMinor?: unknown };
  return {
    gbpMinor: usableMinor(record.gbpMinor),
    eurMinor: usableMinor(record.eurMinor),
  };
}

export function createCatalogStore(client: PrismaClient) {
  return {
    async list(): Promise<StoredCatalogProduct[]> {
      const rows = await client.product.findMany();
      return rows.map((row) => {
        const prices = parsePriceList(row.priceList);
        return {
          id: row.id,
          name: row.name,
          shortDescription: row.shortDescription,
          category: row.category,
          gbpMinor: prices.gbpMinor,
          eurMinor: prices.eurMinor,
        };
      });
    },
  };
}
