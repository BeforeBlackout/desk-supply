import { createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain } from '@e-commerce/domain';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { logMailer } from '../email/log-mailer.js';

const BATCH_LIMIT = 100;

function isUniqueConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === 'P2002') return true;
  if ('cause' in error) return isUniqueConflict(error.cause);
  return false;
}

@Injectable()
export class OrderEmailService {
  private readonly logger = new Logger(OrderEmailService.name);

  @Cron('* * * * *', { timeZone: 'UTC' })
  async deliverConfirmations(): Promise<void> {
    const handled: string[] = [];
    for (let count = 0; count < BATCH_LIMIT; count += 1) {
      try {
        const delivery = await prisma.$transaction(async (tx) => {
          const domain = createDomain({
            ...createOrderPorts(tx),
            clock: { now: () => new Date() },
            mailer: logMailer,
          });
          return domain.deliverNextConfirmation(handled);
        });
        if (!delivery) return;
        handled.push(delivery.orderId);
        if (delivery.status === 'pending') {
          this.logger.log(`Confirmation pending ${delivery.orderId}`);
        } else {
          this.logger.log(`Confirmation sent ${delivery.orderId}`);
        }
      } catch (error) {
        if (isUniqueConflict(error)) {
          this.logger.log('Confirmation already queued');
          continue;
        }
        throw error;
      }
    }
    this.logger.log('Confirmation batch reached the per-tick limit.');
  }
}
