/** Wait before landing on success or failure, like a payment-provider redirect. */
export const PAYMENT_PROCESSING_MS = 2000;

/** Roughly 80% of purchase attempts succeed. */
export const PAYMENT_SUCCESS_RATE = 0.8;

export type PaymentOutcome = 'success' | 'failure';

export function pickPaymentOutcome(
  random: () => number = Math.random,
): PaymentOutcome {
  return random() < PAYMENT_SUCCESS_RATE ? 'success' : 'failure';
}

export function payingHref(
  orderId: string,
  outcome: PaymentOutcome = pickPaymentOutcome(),
): string {
  return `/orders/${orderId}/paying?outcome=${outcome}`;
}
