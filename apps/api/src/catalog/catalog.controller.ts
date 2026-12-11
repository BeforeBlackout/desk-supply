import { Controller, Get, HttpException, Inject, Logger, Query } from '@nestjs/common';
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
    if (!result.ok) {
      throw new HttpException({ code: result.code, message: result.message }, 500);
    }
    for (const item of result.value.omitted) {
      this.logger.warn('Product omitted', { productId: item.id, code: item.code });
    }
    return {
      currency: result.value.currency,
      total: result.value.total,
      limit: result.value.limit,
      nextCursor: encodeCursor(result.value.nextCursor),
      previousCursor: encodeCursor(result.value.previousCursor),
      products: result.value.products,
    };
  }
}
