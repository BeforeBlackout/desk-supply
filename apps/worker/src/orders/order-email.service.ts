import { createDbClock, createOrderPorts, prisma } from '@e-commerce/data';
import {
  createDomain,
  findConfirmationSendError,
  type Mailer,
} from '@e-commerce/domain';
import { Injectable, Logger, Optional } from '@nestjs/common';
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
  private readonly mailer: Mailer;

  constructor(@Optional() mailer?: Mailer) {
    this.mailer = mailer ?? logMailer;
  }

  @Cron('* * * * *', { timeZone: 'UTC', waitForCompletion: true })
  async deliverConfirmations(): Promise<void> {
    const handled: string[] = [];
    for (let count = 0; count < BATCH_LIMIT; count += 1) {
      try {
        const delivery = await prisma.$transaction(async (tx) => {
          const domain = createDomain({
            ...createOrderPorts(tx),
            clock: createDbClock(tx),
            mailer: this.mailer,
          });
          return domain.deliverNextConfirmation(handled);
        });
        if (!delivery) return;
        handled.push(delivery.orderId);
        if (delivery.status === 'pending') {
          this.logger.log(`Confirmation pending ${delivery.orderId}`);
        } else if (delivery.status === 'failed') {
          this.logger.log(`Confirmation failed ${delivery.orderId}`);
        } else {
          this.logger.log(`Confirmation sent ${delivery.orderId}`);
        }
      } catch (error) {
        if (isUniqueConflict(error)) {
          this.logger.log('Confirmation already queued');
          continue;
        }
        const sendError = findConfirmationSendError(error);
        if (sendError) {
          this.logger.error(`Confirmation send threw ${sendError.orderId}`);
          handled.push(sendError.orderId);
          continue;
        }
        this.logger.error(error);
        return;
      }
    }
    this.logger.log('Confirmation batch reached the per-tick limit.');
  }
}
