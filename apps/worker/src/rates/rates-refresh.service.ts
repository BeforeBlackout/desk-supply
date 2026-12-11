import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { DomainServices } from '@e-commerce/domain';
import { DOMAIN } from '../domain/domain.module.js';
import { runTick } from '../logging/tick.js';

@Injectable()
export class RatesRefreshService {
  private readonly logger = new Logger(RatesRefreshService.name);

  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  @Cron('*/30 * * * *', { timeZone: 'UTC', waitForCompletion: true })
  refreshFx(): Promise<void> {
    return runTick(this.logger, 'fx', () => this.domain.refreshFx());
  }

  @Cron('0 0 * * *', { timeZone: 'UTC', waitForCompletion: true })
  refreshVat(): Promise<void> {
    return runTick(this.logger, 'vat', () => this.domain.refreshVat());
  }
}
