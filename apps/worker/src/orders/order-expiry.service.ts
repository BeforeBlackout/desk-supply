import { createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain } from '@e-commerce/domain';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

const BATCH_LIMIT = 100;

@Injectable()
export class OrderExpiryService {
  private readonly logger = new Logger(OrderExpiryService.name);

  @Cron('* * * * *', { timeZone: 'UTC' })
  async expireDueOrders(): Promise<void> {
    for (let count = 0; count < BATCH_LIMIT; count += 1) {
      const expiredId = await prisma.$transaction(async (tx) => {
        const domain = createDomain({
          ...createOrderPorts(tx),
          clock: { now: () => new Date() },
        });
        return domain.expireNextDueOrder();
      });
      if (!expiredId) return;
      this.logger.log(`Expired order ${expiredId}`);
    }
    this.logger.log('Expiry batch reached the per-tick limit.');
  }
}
