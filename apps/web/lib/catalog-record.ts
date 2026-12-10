export type CatalogCurrency = "GBP" | "EUR";

export const catalogCategories = ["furniture", "electronics", "lighting", "stationery", "storage"] as const;

export type CatalogCategory = (typeof catalogCategories)[number];

export type CatalogRecord = {
  id: string;
  name: string;
  shortDescription: string;
  category: CatalogCategory | null;
  unitNetMinor: number;
  convertedFrom: CatalogCurrency | null;
};

export type CatalogPage = {
  currency: CatalogCurrency;
  products: CatalogRecord[];
  total: number;
  limit: number;
  nextCursor: string | null;
  previousCursor: string | null;
};
