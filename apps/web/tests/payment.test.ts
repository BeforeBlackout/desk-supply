import { describe, expect, it } from 'vitest';
import {
  PAYMENT_SUCCESS_RATE,
  payingHref,
  pickPaymentOutcome,
} from '@/lib/payment';

describe('pickPaymentOutcome', () => {
  it('uses PAYMENT_SUCCESS_RATE for success', () => {
    expect(PAYMENT_SUCCESS_RATE).toBe(0.8);
    expect(pickPaymentOutcome(() => 0)).toBe('success');
    expect(pickPaymentOutcome(() => 0.799)).toBe('success');
    expect(pickPaymentOutcome(() => 0.8)).toBe('failure');
    expect(pickPaymentOutcome(() => 0.99)).toBe('failure');
  });
});

describe('payingHref', () => {
  it('embeds the chosen outcome', () => {
    expect(payingHref('ord-1', 'success')).toBe(
      '/orders/ord-1/paying?outcome=success',
    );
    expect(payingHref('ord-1', 'failure')).toBe(
      '/orders/ord-1/paying?outcome=failure',
    );
  });
});
