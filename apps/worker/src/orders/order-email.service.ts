import { createDbClock, createOrderPorts, prisma } from '@e-commerce/data';
import { createDomain, type Mailer } from '@e-commerce/domain';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { logMailer } from '../email/log-mailer.js';
import { errorText, runTick } from '../logging/tick.js';
import { runConfirmationBatch } from './confirmation-batch.js';

@Injectable()
export class OrderEmailService {
  private readonly logger = new Logger(OrderEmailService.name);
  private readonly mailer: Mailer;

  constructor(@Optional() mailer?: Mailer) {
    this.mailer = mailer ?? logMailer;
  }

  @Cron('* * * * *', { timeZone: 'UTC', waitForCompletion: true })
  deliverConfirmations(): Promise<void> {
    return runTick(this.logger, 'email', async (outcome) => {
      const batch = await runConfirmationBatch({
        claim: (handled, options) =>
          prisma.$transaction(async (tx) => {
            const domain = createDomain({
              ...createOrderPorts(tx),
              clock: createDbClock(tx),
            });
            return domain.claimNextConfirmation([...handled], options);
          }),
        send: (input) => this.mailer.send(input),
        finish: (claim, mail) =>
          prisma.$transaction(async (tx) => {
            const domain = createDomain({
              ...createOrderPorts(tx),
              clock: createDbClock(tx),
            });
            return domain.finishConfirmation({
              orderId: claim.orderId,
              attemptCount: claim.attemptCount,
              result: mail,
            });
          }),
        log: (message, fields) => this.logger.log(message, fields),
        error: (message, fields) => this.logger.error(message, fields),
      });
      outcome.handled = batch.handled;
      if (batch.error !== undefined) outcome.error = errorText(batch.error);
    });
  }
}
