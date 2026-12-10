import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { CheckoutScreen } from '@/components/checkout-screen';
import { useCart } from '@/components/cart-provider';
import { lookupCustomer, placeOrder, quoteOrder } from '@/lib/orders-api';
import { PLACE_ATTEMPT_KEY, placeSignature } from '@/lib/place-attempt';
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
function cart() {
  const releaseCustomerCurrency = vi.fn<() => void>();
  const keepCustomerCurrency = vi.fn<() => void>();
  const clear = vi.fn<() => void>();
  const applyCustomerCurrency = vi.fn<ReturnType<typeof useCart>['applyCustomerCurrency']>();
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
    clientReady: true,
    lines: [{ productId: 'keyboard', quantity: 1 }],
    lineProducts: [{
      id: 'keyboard', name: 'Compact keyboard', shortDescription: '', category: 'electronics', unitNetMinor: 4800, convertedFrom: null,
    }],
    catalogError: null,
    retryPricing: noop,
    releaseCustomerCurrency,
    applyCustomerCurrency,
    keepCustomerCurrency,
    openDrawer: noop,
    closeDrawer: noop,
    setCurrency: noop,
    addItem: noop,
    increment: noop,
    decrement: noop,
    remove: noop,
    clear,
  } satisfies ReturnType<typeof useCart>;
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
  sessionStorage.clear();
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
  expect(JSON.parse(sessionStorage.getItem(PLACE_ATTEMPT_KEY) ?? '').idempotencyKey).toBe(first[0].idempotencyKey);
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
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).toBeNull();
  await user.click(placeButton());
  expect(vi.mocked(placeOrder).mock.calls[2][0].idempotencyKey).not.toBe(first[0].idempotencyKey);
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).toBeNull();
  expect(state.clear).toHaveBeenCalledOnce();
  expect(push).toHaveBeenCalledWith('/orders/ord-1');
});

it('starts the next order blank after a successful place, even with an empty cart', async () => {
  const { state, enterEmail, applyCoupon, rerender, user } = setup();
  await enterEmail(customer.email);
  await applyCoupon();
  await waitFor(() => expect(placeButton()).toBeEnabled());
  vi.mocked(placeOrder).mockResolvedValue({ ok: true, value: order });
  state.releaseCustomerCurrency.mockClear();
  state.clear.mockImplementation(() => {
    vi.mocked(useCart).mockReturnValue({ ...state, lines: [], count: 0 });
  });

  await user.click(placeButton());

  await waitFor(() => expect(push).toHaveBeenCalledWith('/orders/ord-1'));
  const releaseAt = state.releaseCustomerCurrency.mock.invocationCallOrder[0];
  expect(releaseAt).toBeLessThan(push.mock.invocationCallOrder[0]);
  expect(state.clear.mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0]);
  rerender(<CheckoutScreen />);
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
  expect(screen.getByRole('textbox', { name: 'Coupon code' })).toHaveValue('');
  expect(screen.queryByText(/doesn't apply/)).not.toBeInTheDocument();
  expect(screen.queryByText(/ALL10/)).not.toBeInTheDocument();
  expect(screen.queryByText('Enter an email address.')).not.toBeInTheDocument();
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).toBeNull();
});

it('keeps the email and coupon when place fails', async () => {
  const { state, enterEmail, applyCoupon, user } = setup();
  await enterEmail(customer.email);
  await applyCoupon();
  await waitFor(() => expect(placeButton()).toBeEnabled());
  vi.mocked(placeOrder).mockResolvedValue({ ok: false, message: 'Not enough stock.' });
  state.releaseCustomerCurrency.mockClear();

  await user.click(placeButton());

  expect(await screen.findByText('Not enough stock.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
  expect(state.clear).not.toHaveBeenCalled();
  expect(state.releaseCustomerCurrency).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  expect(JSON.parse(sessionStorage.getItem(PLACE_ATTEMPT_KEY) ?? '').idempotencyKey).toBe(
    vi.mocked(placeOrder).mock.calls[0][0].idempotencyKey,
  );
});

it('reuses the key, email, and coupons after a remount of the same cart', async () => {
  vi.mocked(placeOrder).mockRejectedValueOnce(new Error('Lost response'));
  const first = setup();
  await first.enterEmail(customer.email);
  await first.applyCoupon();
  await waitFor(() => expect(placeButton()).toBeEnabled());
  await first.user.click(placeButton());
  const key = vi.mocked(placeOrder).mock.calls[0][0].idempotencyKey;
  expect(JSON.parse(sessionStorage.getItem(PLACE_ATTEMPT_KEY) ?? '').idempotencyKey).toBe(key);

  first.unmount();
  const next = setup();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
  await waitFor(() => expect(placeButton()).toBeEnabled());
  vi.mocked(placeOrder).mockResolvedValueOnce({ ok: false, message: 'Still unavailable' });
  await next.user.click(placeButton());
  expect(vi.mocked(placeOrder).mock.calls.at(-1)?.[0].idempotencyKey).toBe(key);
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
});

it('starts empty when a remount has no stored attempt', async () => {
  const first = setup();
  await first.enterEmail(customer.email);
  await first.applyCoupon();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).toBeNull();

  first.unmount();
  setup();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
  expect(screen.queryByText(/ALL10/)).not.toBeInTheDocument();
});

it('drops a stored attempt when the hydrated cart does not match', () => {
  const lines = [{ productId: 'keyboard', quantity: 2 }];
  sessionStorage.setItem(PLACE_ATTEMPT_KEY, JSON.stringify({
    signature: placeSignature(customer.email, lines, ['ALL10']),
    idempotencyKey: 'other-cart',
    email: customer.email,
    couponCodes: ['ALL10'],
  }));
  setup();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
  expect(screen.queryByText(/ALL10/)).not.toBeInTheDocument();
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).toBeNull();
});

it('does not drop a stored attempt before the cart has hydrated', () => {
  const lines = [{ productId: 'keyboard', quantity: 1 }];
  sessionStorage.setItem(PLACE_ATTEMPT_KEY, JSON.stringify({
    signature: placeSignature(customer.email, lines, ['ALL10']),
    idempotencyKey: 'stored-key',
    email: customer.email,
    couponCodes: ['ALL10'],
  }));
  const pending = cart();
  vi.mocked(useCart).mockReturnValue({ ...pending, clientReady: false, lines: [] });
  const view = render(<CheckoutScreen />);
  expect(sessionStorage.getItem(PLACE_ATTEMPT_KEY)).not.toBeNull();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
  expect(screen.queryByText(/ALL10/)).not.toBeInTheDocument();

  vi.mocked(useCart).mockReturnValue(pending);
  view.rerender(<CheckoutScreen />);
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
  expect(JSON.parse(sessionStorage.getItem(PLACE_ATTEMPT_KEY) ?? '').idempotencyKey).toBe('stored-key');
});

it('keeps the email and coupon when checkout is left without placing', async () => {
  const { state, enterEmail, applyCoupon, unmount } = setup();
  await enterEmail(customer.email);
  await applyCoupon();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue(customer.email);
  expect(screen.getByText(/1\. ALL10/)).toBeInTheDocument();
  state.releaseCustomerCurrency.mockClear();
  state.keepCustomerCurrency.mockClear();

  unmount();

  expect(state.releaseCustomerCurrency).not.toHaveBeenCalled();
  expect(state.keepCustomerCurrency).toHaveBeenCalled();
});

it('disables the coupon until one customer is loaded', async () => {
  const { enterEmail } = setup();
  expect(screen.getByRole('textbox', { name: 'Coupon code' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

  await enterEmail(customer.email);
  await screen.findByText('Ada');

  expect(screen.getByRole('textbox', { name: 'Coupon code' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();

  await enterEmail('');
  expect(screen.getByRole('textbox', { name: 'Coupon code' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

it('does not ask the browser to refill the email or coupon', () => {
  setup();
  const email = screen.getByRole('textbox', { name: 'Email address' });
  const coupon = screen.getByRole('textbox', { name: 'Coupon code' });
  expect(email).toHaveAttribute('type', 'email');
  expect(email).toHaveAttribute('autocomplete', 'off');
  expect(email).not.toHaveAttribute('autocomplete', 'email');
  expect(coupon).toHaveAttribute('autocomplete', 'off');
  expect(coupon.closest('form')).toHaveAttribute('autocomplete', 'off');
});

it('still refuses a coupon that matches no current line', async () => {
  vi.mocked(lookupCustomer).mockResolvedValue({
    ok: true,
    value: {
      ...customer,
      coupons: [
        ...customer.coupons,
        { code: 'FURN10', discountPercentage: 10, category: 'furniture', expired: false },
      ],
    },
  });
  const { enterEmail, user } = setup();
  await enterEmail(customer.email);
  await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'FURN10');
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByText("This coupon doesn't apply to any item in this order.")).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
});
