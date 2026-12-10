import type { Metadata } from 'next';
import { ShopScreen } from '@/components/shop-screen';
import { AppShell } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Cart',
  description: 'Review the items in your Desk Supply cart.',
};

export default function CartPage() {
  return (
    <AppShell active="shop">
      <ShopScreen />
    </AppShell>
  );
}
