import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { DomainServices } from '@e-commerce/domain';
import { DOMAIN } from '../domain/domain.module.js';

@Injectable()
export class RatesRefreshService {
  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  @Cron('*/30 * * * *', { timeZone: 'UTC', waitForCompletion: true })
  refreshFx(): Promise<void> {
    return this.domain.refreshFx();
  }

  @Cron('0 0 * * *', { timeZone: 'UTC', waitForCompletion: true })
  refreshVat(): Promise<void> {
    return this.domain.refreshVat();
  }
}
