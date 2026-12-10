import type { PrismaClient, ProductCategory } from "@prisma/client";
import { PriceListModel } from "./models/price-list-model.js";

export type StoredCatalogProduct = {
  id: string;
  name: string;
  shortDescription: string;
  category: ProductCategory | null;
  gbpMinor: number | null;
  eurMinor: number | null;
};

function usableMinor(value: number | null): number | null {
  if (value === null || !Number.isInteger(value) || value < 0) return null;
  return value;
}

export function createCatalogStore(client: PrismaClient) {
  return {
    async list(): Promise<StoredCatalogProduct[]> {
      const rows = await client.product.findMany({ include: { priceList: true } });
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
          shortDescription: row.shortDescription,
          category: row.category,
          gbpMinor: usableMinor(prices?.gbpMinor ?? null),
          eurMinor: usableMinor(prices?.eurMinor ?? null),
        };
      });
    },
  };
}
