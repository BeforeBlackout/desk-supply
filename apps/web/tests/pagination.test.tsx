import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OrdersScreen } from '@/components/orders-screen';
import { ProductCatalog } from '@/components/product-catalog';
import { loadCatalog } from '@/lib/load-catalog';
import { loadOrder, loadOrders } from '@/lib/orders-api';
import { deferred, shopOrder } from './web-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn<() => void>(), refresh: vi.fn<() => void>() }),
}));
vi.mock('@/components/cart-provider', () => ({ useCart: () => ({ currency: 'GBP' }) }));
vi.mock('@/lib/load-catalog', () => ({ loadCatalog: vi.fn<typeof loadCatalog>() }));
vi.mock('@/lib/orders-api', () => ({
  loadOrders: vi.fn<typeof loadOrders>(),
  loadOrder: vi.fn<typeof loadOrder>(),
}));

type TestPage = { id: string; cursor: string | null } | null;
type TestLoad = (cursor: string | null) => Promise<TestPage>;

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.useRealTimers());

const cases = {
  catalog: {
    component: <ProductCatalog />,
    mock(load: TestLoad) {
      vi.mocked(loadCatalog).mockImplementation(async (currency, query) => {
        const page = await load(query?.cursor ?? null);
        if (!page) return { ok: false, message: 'Prices are unavailable right now.' };
        return {
          ok: true, currency, total: 3, limit: 20, nextCursor: page.cursor, previousCursor: null,
          products: [{
            id: page.id, name: page.id, category: 'electronics', shortDescription: '', unitNetMinor: 4800, convertedFrom: null,
          }],
        };
      });
    },
    row(id: string) { return screen.queryByRole('heading', { name: id }); },
    async change(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole('button', { name: /sort by price/i }));
    },
  },
  orders: {
    component: <OrdersScreen />,
    mock(load: TestLoad) {
      vi.mocked(loadOrders).mockImplementation(async (query) => {
        const page = await load(query?.cursor ?? null);
        if (!page) return { ok: false, message: 'Orders are unavailable right now.' };
        return { ok: true, value: { total: 3, orders: [shopOrder({ id: page.id })], nextCursor: page.cursor } };
      });
    },
    row(id: string) { return screen.queryAllByRole('link', { name: `Open order ${id}` })[0] ?? null; },
    async change(user: ReturnType<typeof userEvent.setup>) {
      const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Date range' });
      await user.selectOptions(select, select.value === 'all' ? '30d' : 'all');
    },
  },
};

it.each(Object.entries(cases))('%s retries the same cursor and discards results from old filter visits', async (_name, view) => {
  const late = deferred<TestPage>();
  const load = vi.fn<TestLoad>()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'A first', cursor: 'A2' })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'A second', cursor: 'A3' })
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce({ id: 'B first', cursor: null })
    .mockResolvedValueOnce({ id: 'A fresh', cursor: null });
  view.mock(load);
  const user = userEvent.setup();
  render(view.component);

  await user.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(view.row('A first')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(view.row('A first')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(view.row('A second')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Load more' }));
  await view.change(user);
  expect(view.row('B first')).toBeInTheDocument();
  await view.change(user);
  await act(() => late.resolve({ id: 'Old A third', cursor: null }));
  expect(view.row('A fresh')).toBeInTheDocument();
  expect(view.row('A second')).not.toBeInTheDocument();
  expect(view.row('Old A third')).not.toBeInTheDocument();
  expect(load.mock.calls.flat()).toEqual([null, null, 'A2', 'A2', 'A3', null, null]);
});

it('closes the payment action on an already-open orders list and refreshes the affected row', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-01T12:09:59.999Z'));
  const payable = shopOrder({ actions: ['pay'] });
  const page = Promise.resolve({ ok: true as const, value: { total: 1, orders: [payable], nextCursor: null } });
  vi.mocked(loadOrders).mockReturnValueOnce(page);
  vi.mocked(loadOrder).mockResolvedValueOnce({ ok: true, value: shopOrder({ paymentStatus: 'expired' }) });
  render(<OrdersScreen />);
  await act(() => page);
  expect(screen.getAllByRole('link', { name: 'Pay now' }).length).toBeGreaterThan(0);
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(screen.queryAllByRole('link', { name: 'Pay now' })).toHaveLength(0);
  expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
  expect(loadOrder).toHaveBeenCalledExactlyOnceWith(payable.id, true);
});
