export type CatalogCategory = 'furniture' | 'electronics' | 'lighting' | 'stationery' | 'storage';

export type CatalogResponse = {
  currency: 'GBP' | 'EUR';
  total: number;
  limit: number;
  nextCursor: string | null;
  previousCursor: string | null;
  products: Array<{
    id: string;
    name: string;
    shortDescription: string;
    category: CatalogCategory | null;
    unitNetMinor: number;
    convertedFrom: 'GBP' | 'EUR' | null;
  }>;
};
