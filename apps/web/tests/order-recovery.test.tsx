import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OrderReadError } from '@/components/order-read-error';
import { PaymentProcessingScreen } from '@/components/payment-processing-screen';
import { payOrder } from '@/lib/orders-api';
import { PAYMENT_PROCESSING_MS } from '@/lib/payment';
import { deferred } from './web-fixtures';

const router = vi.hoisted(() => ({
  replace: vi.fn<(href: string) => void>(),
  refresh: vi.fn<() => void>(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/orders-api', () => ({ payOrder: vi.fn<typeof payOrder>() }));

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.useRealTimers());

it('retries unavailable order reads without posting a payment', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<OrderReadError message="Try again later" />);
  await user.click(screen.getByRole('button', { name: 'Retry order read' }));
  expect(router.refresh).toHaveBeenCalledOnce();
  rerender(<OrderReadError message="Try again later" retryHref="/orders/ord-1?fresh=1" />);
  await user.click(screen.getByRole('button', { name: 'Retry order read' }));
  expect(router.replace).toHaveBeenCalledExactlyOnceWith('/orders/ord-1?fresh=1');
  expect(payOrder).not.toHaveBeenCalled();
});

it('leaves the payment route after a conflict instead of retrying the submission', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-01T12:09:00.000Z'));
  const payment = deferred<Awaited<ReturnType<typeof payOrder>>>();
  vi.mocked(payOrder).mockReturnValueOnce(payment.promise);
  const component = <PaymentProcessingScreen orderId="ord-1" outcome="failure" amountLabel="£57.60" expiresAt="2026-06-01T12:10:00.000Z" />;
  const { rerender } = render(component);
  await act(() => vi.advanceTimersByTimeAsync(PAYMENT_PROCESSING_MS));
  expect(payOrder).toHaveBeenCalledExactlyOnceWith('ord-1', 'failure');
  await act(() => payment.resolve({ ok: false, message: 'This order cannot be paid.' }));
  expect(router.replace).toHaveBeenCalledExactlyOnceWith('/orders/ord-1?notice=This%20order%20cannot%20be%20paid.');
  expect(router.refresh).toHaveBeenCalledOnce();
  rerender(<OrderReadError message="Try again later" />);
  await act(() => vi.runOnlyPendingTimersAsync());
  expect(payOrder).toHaveBeenCalledOnce();
});
