import type { Mailer } from '@e-commerce/domain';
import { Logger } from '@nestjs/common';

const logger = new Logger('LogMailer');

const TEMPORARY_FAILURE = 'The confirmation email could not be sent.';
/** Roughly 30% of attempts fail so local delivery looks flaky without sticking forever. */
const FAIL_RATE = 0.3;

export const logMailer: Mailer = {
  async send(input) {
    const attempt = input.attemptCount + 1;
    const to = input.payload.customerEmail;
    logger.log('order-email', { phase: 'attempt', attempt, orderId: input.orderId, to });
    if (Math.random() < FAIL_RATE) {
      logger.warn('order-email', { phase: 'failed', orderId: input.orderId, to });
      return { ok: false, message: TEMPORARY_FAILURE };
    }
    logger.log('order-email', { phase: 'sent', orderId: input.orderId, to });
    return { ok: true };
  },
};
