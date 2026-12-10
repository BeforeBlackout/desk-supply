'use client';

import type { ReactNode } from 'react';
import { CartDrawer } from '@/components/cart-drawer';
import { CartToastStack } from '@/components/cart-toast-stack';
import { useCart } from '@/components/cart-provider';

export function CartFrame({ children }: { children: ReactNode }) {
  const { drawerOpen, toasts } = useCart();

  return (
    <div className="relative min-h-screen">
      <div
        className="mx-auto min-h-screen w-full max-w-7xl"
        inert={drawerOpen}
      >
        {children}
      </div>
      {drawerOpen ? <CartDrawer /> : null}
      <CartToastStack toasts={toasts} />
    </div>
  );
}
