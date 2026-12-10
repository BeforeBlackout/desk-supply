import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { CartDrawer } from '@/components/cart-drawer';
import { CartProvider, useCart } from '@/components/cart-provider';
import { CART_STORAGE_KEY } from '@/lib/cart-storage';
import { loadCatalog } from '@/lib/load-catalog';

vi.mock('next/navigation', () => ({
  useRouter: () => ({}), usePathname: () => '/cart',
}));
vi.mock('@/lib/load-catalog', () => ({ loadCatalog: vi.fn<typeof loadCatalog>() }));

function Controls() {
  const { setCurrency } = useCart();
  return <button type="button" onClick={() => setCurrency('EUR')}>Switch to EUR</button>;
}

it('preserves the cart and replaces stale currency prices with a retryable unavailable state', async () => {
  const lines = [{ productId: 'keyboard', quantity: 2 }];
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ currency: 'GBP', lines }));
  vi.mocked(loadCatalog)
    .mockResolvedValueOnce({
      ok: true, currency: 'GBP', total: 1, limit: 20, nextCursor: null, previousCursor: null,
      products: [{
        id: 'keyboard', name: 'Compact keyboard', shortDescription: '', category: null, unitNetMinor: 4800, convertedFrom: null,
      }],
    })
    .mockResolvedValueOnce({ ok: false, message: 'Unavailable' })
    .mockResolvedValueOnce({
      ok: true, currency: 'EUR', total: 1, limit: 20, nextCursor: null, previousCursor: null,
      products: [{
        id: 'keyboard', name: 'Compact keyboard', shortDescription: '', category: null, unitNetMinor: 5600, convertedFrom: null,
      }],
    });
  const user = userEvent.setup();
  // Keep the drawer's focus trap mounted while simulating a currency change.
  render(<CartProvider><CartDrawer /><Controls /></CartProvider>);
  const drawer = within(screen.getByRole('dialog', { name: 'Your cart' }));
  expect(await drawer.findAllByText('£96.00')).toHaveLength(2);
  await user.click(screen.getByRole('button', { name: 'Switch to EUR' }));
  expect(await drawer.findByRole('alert')).toHaveTextContent('Prices are unavailable');
  expect(drawer.getByText('2 items')).toBeInTheDocument();
  expect(drawer.getByText('Price unavailable')).toBeInTheDocument();
  expect(drawer.getByText('Unavailable', { exact: true })).toBeInTheDocument();
  expect(drawer.queryByText('£96.00')).not.toBeInTheDocument();
  expect(drawer.queryByRole('status', { name: 'Updating price' })).not.toBeInTheDocument();

  await user.click(drawer.getByRole('button', { name: 'Retry prices' }));
  expect(await drawer.findAllByText('€112.00')).toHaveLength(2);
  expect(loadCatalog).toHaveBeenLastCalledWith('EUR', { ids: ['keyboard'] });
});
