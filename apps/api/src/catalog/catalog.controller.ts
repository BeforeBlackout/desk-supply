import { Controller, Get, Inject, Logger, Query } from '@nestjs/common';
import { CatalogQuery } from '@e-commerce/data';
import type { DomainServices } from '@e-commerce/domain';

import { DOMAIN } from '../domain/domain.module.js';
import { decodeCursor, encodeCursor } from './catalog-cursor.js';
import type { CatalogResponse } from './catalog-types.js';

@Controller('catalog')
export class CatalogController {
  private readonly logger = new Logger(CatalogController.name);

  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  @Get()
  async list(@Query() query: CatalogQuery): Promise<CatalogResponse> {
    const result = await this.domain.listCatalogPrices({
      currency: query.currency,
      ids: query.ids,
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
