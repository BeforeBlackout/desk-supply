import { createDbClock, createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain, findConfirmationSendError } from '@e-commerce/domain';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { runTick } from '../logging/tick.js';

const BATCH_LIMIT = 100;

@Injectable()
export class OrderExpiryService {
  private readonly logger = new Logger(OrderExpiryService.name);

  @Cron('* * * * *', { timeZone: 'UTC', waitForCompletion: true })
  expireDueOrders(): Promise<void> {
    return runTick(this.logger, 'expiry', async (outcome) => {
      const handled: string[] = [];
      try {
        for (let count = 0; count < BATCH_LIMIT; count += 1) {
          try {
            const result = await prisma.$transaction(async (tx) => {
              const domain = createDomain({
                ...createOrderPorts(tx),
                clock: createDbClock(tx),
              });
              return domain.expireNextDueOrder(handled);
            });
            if (!result) return;
            handled.push(result.id);
            if (result.expired) {
              this.logger.log('Expired order', { orderId: result.id });
            } else {
              this.logger.log('Expiry skipped', { orderId: result.id });
            }
          } catch (error) {
            this.logger.error(error);
            const sendError = findConfirmationSendError(error);
            if (sendError) {
              handled.push(sendError.orderId);
            }
          }
        }
        this.logger.log('Expiry batch reached the per-tick limit.');
      } finally {
        outcome.handled = handled.length;
      }
    });
  }
}
