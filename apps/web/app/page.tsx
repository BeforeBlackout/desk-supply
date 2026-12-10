import type { Metadata } from 'next';
import { ShopScreen } from '@/components/shop-screen';
import { AppShell } from '@/components/site-header';

// This page shares the root segment, so the layout title template does not apply here.
export const metadata: Metadata = {
  title: { absolute: 'Shop · Desk Supply' },
  description:
    'Everyday desk essentials for a more comfortable, productive workspace.',
};

export default function Home() {
  return (
    <AppShell active="shop">
      <ShopScreen />
    </AppShell>
  );
}
