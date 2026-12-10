import { convertMinor } from '../money.js';
import type {
  CatalogCursor,
  CatalogListInput,
  CatalogOrder,
  CatalogPrices,
  CatalogProductRecord,
  DomainPorts,
  OrderCurrencyCode,
  PricedCatalogProduct,
} from '../ports/index.js';

const PAGE_SIZE = 20;

function required<T>(value: T | undefined, name: string): T {
  if (value === undefined) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

function otherCurrency(currency: OrderCurrencyCode): OrderCurrencyCode {
  return currency === 'GBP' ? 'EUR' : 'GBP';
}

function nativeMinor(product: CatalogProductRecord, currency: OrderCurrencyCode): number | null {
  return currency === 'GBP' ? product.gbpMinor : product.eurMinor;
}

function sourceMinor(product: CatalogProductRecord, currency: OrderCurrencyCode): number | null {
  return currency === 'GBP' ? product.eurMinor : product.gbpMinor;
}

function byId(left: { id: string }, right: { id: string }): number {
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

function comparePrice(
  left: { unitNetMinor: number; id: string },
  right: { unitNetMinor: number; id: string },
  order: CatalogOrder,
): number {
  if (left.unitNetMinor !== right.unitNetMinor) {
    const delta = left.unitNetMinor - right.unitNetMinor;
    return order === 'asc' ? delta : -delta;
  }
  return byId(left, right);
}

function matchesQuery(product: PricedCatalogProduct, q: string | undefined): boolean {
  const needle = q?.trim().toLowerCase() ?? '';
  if (needle.length === 0) return true;
  if (product.name.toLowerCase().includes(needle)) return true;
  return product.category?.toLowerCase().includes(needle) ?? false;
}

function pageRows(
  rows: PricedCatalogProduct[],
  order: CatalogOrder,
  cursor: CatalogCursor | undefined,
): { products: PricedCatalogProduct[]; nextCursor: CatalogCursor | null; previousCursor: CatalogCursor | null } {
  const sorted = [...rows].sort((left, right) => comparePrice(left, right, order));
  const boundary = cursor ? { unitNetMinor: cursor.unitNetMinor, id: cursor.id } : null;
  let window: PricedCatalogProduct[];
  if (!boundary || !cursor) {
    window = sorted.slice(0, PAGE_SIZE);
  } else if (cursor.direction === 'next') {
    const start = sorted.findIndex((item) => comparePrice(item, boundary, order) > 0);
    window = start === -1 ? [] : sorted.slice(start, start + PAGE_SIZE);
  } else {
    window = sorted.filter((item) => comparePrice(item, boundary, order) < 0).slice(-PAGE_SIZE);
  }

  const first = window[0];
  const last = window[window.length - 1];
  const firstOfAll = sorted[0];
  const previousCursor =
    first && firstOfAll && comparePrice(first, firstOfAll, order) > 0
      ? { unitNetMinor: first.unitNetMinor, id: first.id, direction: 'prev' as const }
      : null;
  const nextCursor =
    last && sorted.some((item) => comparePrice(item, last, order) > 0)
      ? { unitNetMinor: last.unitNetMinor, id: last.id, direction: 'next' as const }
      : null;

  return { products: window, nextCursor, previousCursor };
}

export function createCatalogServices(ports: DomainPorts): {
  listCatalogPrices(input: CatalogListInput): Promise<CatalogPrices>;
} {
  return {
    async listCatalogPrices(input) {
      const products = required(ports.products, 'product catalog');
      const fxQuotes = required(ports.fxQuotes, 'FX quotes');
      const loaded = await products.list();
      const wanted = input.ids ? new Set(input.ids) : null;
      const selected = (wanted ? loaded.filter((product) => wanted.has(product.id)) : loaded).sort(byId);

      const omitted = selected
        .filter((product) => nativeMinor(product, input.currency) == null && sourceMinor(product, input.currency) == null)
        .map((product) => ({ id: product.id, code: 'product_not_priced' as const }));
      const priced = selected.filter(
        (product) => nativeMinor(product, input.currency) != null || sourceMinor(product, input.currency) != null,
      );

      const base = otherCurrency(input.currency);
      const pair = `${base}→${input.currency}`;
      const needsRate = priced.some((product) => nativeMinor(product, input.currency) == null);
      const rate = needsRate ? await fxQuotes.find({ base, quote: input.currency }) : null;
      if (needsRate && rate == null) {
        throw new Error(`FX quote ${pair} is not stored.`);
      }

      const rows: PricedCatalogProduct[] = priced.map((product) => {
        const native = nativeMinor(product, input.currency);
        if (native != null) {
          return {
            id: product.id,
            name: product.name,
            shortDescription: product.shortDescription,
            category: product.category,
            unitNetMinor: native,
            convertedFrom: null,
          };
        }
        const source = sourceMinor(product, input.currency);
        if (source == null || rate == null) {
          throw new Error(`FX quote ${pair} is not stored.`);
        }
        return {
          id: product.id,
          name: product.name,
          shortDescription: product.shortDescription,
          category: product.category,
          unitNetMinor: convertMinor(source, rate, pair),
          convertedFrom: base,
        };
      });

      const omittedSorted = omitted.sort(byId);
      if (input.ids) {
        return {
          currency: input.currency,
          products: rows.sort(byId),
          omitted: omittedSorted,
          total: rows.length,
          limit: PAGE_SIZE,
          nextCursor: null,
          previousCursor: null,
        };
      }

      const order = input.order ?? 'asc';
      const matched = rows.filter((product) => matchesQuery(product, input.q));
      const page = pageRows(matched, order, input.cursor);
      return {
        currency: input.currency,
        products: page.products,
        omitted: omittedSorted,
        total: matched.length,
        limit: PAGE_SIZE,
        nextCursor: page.nextCursor,
        previousCursor: page.previousCursor,
      };
    },
  };
}
