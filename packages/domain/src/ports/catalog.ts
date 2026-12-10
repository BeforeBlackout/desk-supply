import type { OrderCurrencyCode } from './rates.js';

export type ProductCategoryCode = 'furniture' | 'electronics' | 'lighting' | 'stationery' | 'storage';

export type CatalogOrder = 'asc' | 'desc';

export type CatalogCursor = {
  unitNetMinor: number;
  id: string;
  direction: 'next' | 'prev';
};

export type CatalogListInput = {
  currency: OrderCurrencyCode;
  ids?: string[];
  q?: string;
  order?: CatalogOrder;
  cursor?: CatalogCursor;
};

export type CatalogProductRecord = {
  id: string;
  name: string;
  shortDescription: string;
  category: ProductCategoryCode | null;
  gbpMinor: number | null;
  eurMinor: number | null;
};

export type ProductCatalog = {
  list(): Promise<CatalogProductRecord[]>;
};

export type FxQuoteReader = {
  find(input: { base: OrderCurrencyCode; quote: OrderCurrencyCode }): Promise<string | null>;
};

export type PricedCatalogProduct = {
  id: string;
  name: string;
  shortDescription: string;
  category: ProductCategoryCode | null;
  unitNetMinor: number;
  convertedFrom: OrderCurrencyCode | null;
};

export type CatalogOmission = {
  id: string;
  code: 'product_not_priced';
};

export type CatalogPrices = {
  currency: OrderCurrencyCode;
  products: PricedCatalogProduct[];
  omitted: CatalogOmission[];
  total: number;
  limit: number;
  nextCursor: CatalogCursor | null;
  previousCursor: CatalogCursor | null;
};
