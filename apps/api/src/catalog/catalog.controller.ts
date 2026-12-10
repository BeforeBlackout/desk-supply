import { BadRequestException, Controller, Get, Inject, Logger, Query } from '@nestjs/common';
import { CatalogQuery } from '@e-commerce/data';
import type { CatalogCursor, DomainServices } from '@e-commerce/domain';
import { DOMAIN } from '../domain/domain.module.js';

type CatalogCategory = 'furniture' | 'electronics' | 'lighting' | 'stationery' | 'storage';

type CatalogResponse = {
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

function encodeCursor(cursor: CatalogCursor | null): string | null {
  if (!cursor) return null;
  return Buffer.from(
    JSON.stringify({ p: cursor.unitNetMinor, id: cursor.id, d: cursor.direction }),
    'utf8',
  ).toString('base64url');
}

function decodeCursor(value: string): CatalogCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException({ code: 'invalid_cursor', message: 'The page cursor is not valid.' });
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new BadRequestException({ code: 'invalid_cursor', message: 'The page cursor is not valid.' });
  }
  const record = parsed as { p?: unknown; id?: unknown; d?: unknown };
  if (
    typeof record.p !== 'number' ||
    !Number.isInteger(record.p) ||
    record.p < 0 ||
    typeof record.id !== 'string' ||
    !/^[A-Za-z0-9-]+$/.test(record.id) ||
    (record.d !== 'next' && record.d !== 'prev')
  ) {
    throw new BadRequestException({ code: 'invalid_cursor', message: 'The page cursor is not valid.' });
  }
  return { unitNetMinor: record.p, id: record.id, direction: record.d };
}

@Controller('catalog')
export class CatalogController {
  private readonly logger = new Logger(CatalogController.name);

  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  @Get()
  async list(@Query() query: CatalogQuery): Promise<CatalogResponse> {
    const ids = query.ids?.split(',').filter((id) => id.length > 0);
    const result = await this.domain.listCatalogPrices({
      currency: query.currency,
      ids,
      q: query.q,
      order: query.order,
      cursor: query.cursor ? decodeCursor(query.cursor) : undefined,
    });
    for (const item of result.omitted) {
      this.logger.warn(`Product ${item.id} omitted: ${item.code}`);
    }
    return {
      currency: result.currency,
      total: result.total,
      limit: result.limit,
      nextCursor: encodeCursor(result.nextCursor),
      previousCursor: encodeCursor(result.previousCursor),
      products: result.products,
    };
  }
}
