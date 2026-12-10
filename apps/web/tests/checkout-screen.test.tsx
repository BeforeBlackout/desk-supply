import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { CheckoutScreen } from '@/components/checkout-screen';
import { useCart } from '@/components/cart-provider';
import { lookupCustomer, placeOrder, quoteOrder } from '@/lib/orders-api';
import { customer, deferred, shopOrder } from './web-fixtures';

const { push } = vi.hoisted(() => ({ push: vi.fn<(href: string) => void>() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/components/cart-provider', () => ({ useCart: vi.fn<typeof useCart>() }));
vi.mock('@/lib/orders-api', () => ({
  lookupCustomer: vi.fn<typeof lookupCustomer>(),
  quoteOrder: vi.fn<typeof quoteOrder>(),
  placeOrder: vi.fn<typeof placeOrder>(),
}));

const order = shopOrder();
const noop = () => {};
function cart(): ReturnType<typeof useCart> {
  return {
    count: 1,
    subtotal: 48,
    entries: [],
    currency: 'GBP',
    shownCurrency: 'GBP',
    pricing: false,
    drawerOpen: false,
    toasts: [],
    currencyLocked: false,
    lines: [{ productId: 'keyboard', quantity: 1 }],
    lineProducts: [{
      id: 'keyboard', name: 'Compact keyboard', shortDescription: '', category: 'electronics', unitNetMinor: 4800, convertedFrom: null,
    }],
    catalogError: null,
    retryPricing: noop,
    releaseCustomerCurrency: noop,
    applyCustomerCurrency: vi.fn<ReturnType<typeof useCart>['applyCustomerCurrency']>(),
    keepCustomerCurrency: vi.fn<() => void>(),
    openDrawer: noop,
    closeDrawer: noop,
    setCurrency: noop,
    addItem: noop,
    increment: noop,
    decrement: noop,
    remove: noop,
    clear: vi.fn<() => void>(),
  };
}

function setup() {
  const state = cart();
  vi.mocked(useCart).mockReturnValue(state);
  const view = render(<CheckoutScreen />);
  const user = userEvent.setup();
  const email = screen.getByRole('textbox', { name: 'Email address' });
  async function enterEmail(value: string) {
    await user.clear(email);
    if (value) await user.type(email, value);
    if (value.endsWith('.com')) {
      await waitFor(() => expect(lookupCustomer).toHaveBeenLastCalledWith(value));
    }
  }
  async function applyCoupon() {
    await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'ALL10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
  }
  return { ...view, state, user, enterEmail, applyCoupon };
}

const placeButton = () => screen.getByRole('button', { name: 'Place order' });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(lookupCustomer).mockResolvedValue({ ok: true, value: customer });
  vi.mocked(quoteOrder).mockResolvedValue({ ok: true, value: order });
});

it('keeps a previous quote visible without accepting a superseded or failed quote', async () => {
  const { enterEmail, applyCoupon, state, rerender, user } = setup();
  await enterEmail(customer.email);
  await waitFor(() => expect(placeButton()).toBeEnabled());

  const couponQuote = deferred<Awaited<ReturnType<typeof quoteOrder>>>();
  const lineQuote = deferred<Awaited<ReturnType<typeof quoteOrder>>>();
  vi.mocked(quoteOrder).mockReturnValueOnce(couponQuote.promise).mockReturnValueOnce(lineQuote.promise);
  await applyCoupon();
  expect(screen.getByText('Total payable')).toBeInTheDocument();
  expect(placeButton()).toBeDisabled();
  vi.mocked(useCart).mockReturnValue({ ...state, lines: [{ productId: 'keyboard', quantity: 2 }], count: 2 });
  rerender(<CheckoutScreen />);
  await act(() => couponQuote.resolve({ ok: true, value: order }));
  expect(placeButton()).toBeDisabled();
  await act(() => lineQuote.resolve({ ok: false, message: 'Not enough stock.' }));
  expect(placeButton()).toBeDisabled();
  expect(screen.queryByText('Total payable')).not.toBeInTheDocument();
  expect(screen.getAllByText('Not enough stock.')).toHaveLength(2);

  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(quoteOrder).toHaveBeenLastCalledWith({
    email: customer.email, lines: [{ productId: 'keyboard', quantity: 2 }], couponCodes: [],
  });
  expect(placeButton()).toBeEnabled();
  expect(placeOrder).not.toHaveBeenCalled();
});

it.each(['newer', 'cleared', 'invalid', 'unmounted'] as const)('ignores a lookup after the email is %s', async (scenario) => {
  const late = deferred<Awaited<ReturnType<typeof lookupCustomer>>>();
  vi.mocked(lookupCustomer).mockReturnValueOnce(late.promise);
  const { enterEmail, applyCoupon, state, unmount } = setup();
  await enterEmail('old@example.com');
  if (scenario === 'unmounted') unmount();
  else await enterEmail(scenario === 'newer' ? customer.email : scenario === 'invalid' ? 'ada@' : '');
  if (scenario === 'newer') {
    await screen.findByText('Ada');
    await applyCoupon();
  }

  await act(() => late.resolve({
    ok: true,
    value: { ...customer, email: 'old@example.com', name: 'Old shopper', orderCurrency: 'EUR' },
  }));
  expect(state.applyCustomerCurrency).not.toHaveBeenCalledWith('EUR');
  expect(screen.queryByText('Old shopper')).not.toBeInTheDocument();
  if (scenario === 'newer') {
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
    expect(state.applyCustomerCurrency).toHaveBeenCalledExactlyOnceWith('GBP');
  }
  if (scenario === 'unmounted') expect(state.keepCustomerCurrency).toHaveBeenCalledOnce();
});

it.each(['email', 'lines', 'coupons'] as const)('drops the placement key when %s change, even after reverting', async (field) => {
  vi.mocked(placeOrder).mockRejectedValueOnce(new Error('Lost response'))
    .mockResolvedValueOnce({ ok: false, message: 'Still unavailable' })
    .mockResolvedValueOnce({ ok: true, value: order });
  const { state, enterEmail, applyCoupon, rerender, user } = setup();
  await enterEmail(customer.email);
  await waitFor(() => expect(placeButton()).toBeEnabled());
  await user.click(placeButton());
  await user.click(placeButton());
  const [first, retry] = vi.mocked(placeOrder).mock.calls;
  expect(first[0].idempotencyKey).toBe(retry[0].idempotencyKey);
  if (field === 'email') {
    await enterEmail('');
    await enterEmail(customer.email);
  } else if (field === 'lines') {
    vi.mocked(useCart).mockReturnValue({ ...state, lines: [{ productId: 'keyboard', quantity: 2 }] });
    rerender(<CheckoutScreen />);
    vi.mocked(useCart).mockReturnValue(state);
    rerender(<CheckoutScreen />);
    await act(async () => {});
  } else {
    await applyCoupon();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
  }
  await waitFor(() => expect(placeButton()).toBeEnabled());
  await user.click(placeButton());
  expect(vi.mocked(placeOrder).mock.calls[2][0].idempotencyKey).not.toBe(first[0].idempotencyKey);
  expect(state.clear).toHaveBeenCalledOnce();
  expect(push).toHaveBeenCalledWith('/orders/ord-1');
});
