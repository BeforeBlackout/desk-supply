import type { Mailer } from '@e-commerce/domain';
import { Logger } from '@nestjs/common';

const logger = new Logger('LogMailer');

const TEMPORARY_FAILURE = 'The confirmation email could not be sent.';

export const logMailer: Mailer = {
  async send(input) {
    if (input.attemptCount === 0) {
      return { ok: false, message: TEMPORARY_FAILURE };
    }
    logger.log(`order-email ${input.orderId}`);
    return { ok: true };
  },
};
