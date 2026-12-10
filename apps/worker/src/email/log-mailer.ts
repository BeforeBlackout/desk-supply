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
    logger.log(`order-email attempt ${attempt} order=${input.orderId} to=${to}`);
    if (Math.random() < FAIL_RATE) {
      logger.warn(`order-email failed order=${input.orderId} to=${to}`);
      return { ok: false, message: TEMPORARY_FAILURE };
    }
    logger.log(`order-email sent order=${input.orderId} to=${to}`);
    return { ok: true };
  },
};
