import type { ReactNode } from 'react';
import Link from 'next/link';
import { CartFrame } from '@/components/cart-frame';
import { HeaderControls } from '@/components/header-controls';
import { Icon } from '@/components/icon';

export function AppShell({
  active,
  showCart = true,
  children,
}: {
  active: 'shop' | 'orders' | null;
  showCart?: boolean;
  children: ReactNode;
}) {
  return (
    <CartFrame>
      <SiteHeader active={active} showCart={showCart} />
      <main>{children}</main>
    </CartFrame>
  );
}

export function SiteHeader({
  active,
  showCart,
}: {
  active: 'shop' | 'orders' | null;
  showCart: boolean;
}) {
  return (
    <header className="border-b border-[#dce3ec] bg-white">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[1fr_auto] items-center gap-x-3 gap-y-3 px-4 py-3 sm:grid-cols-[1fr_auto_1fr] sm:px-8 sm:py-3.5 xl:px-14">
        <Link
          href="/"
          className="flex w-fit items-center gap-2.25 rounded-lg transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          <span className="flex shrink-0 rounded-lg bg-[#122940] p-1.75">
            <Icon name="bag" alt="" />
          </span>
          <span className="text-[17px] font-bold leading-6 text-[#192432] sm:text-[19px] sm:leading-6.5">
            Desk Supply
          </span>
        </Link>
        <nav
          aria-label="Primary"
          className="col-span-2 flex items-center justify-center gap-1 sm:col-span-1 sm:col-start-2 sm:row-start-1"
        >
          <NavLink href="/" active={active === 'shop'}>
            Shop
          </NavLink>
          <NavLink href="/orders" active={active === 'orders'}>
            Orders
          </NavLink>
        </nav>
        <HeaderControls showCart={showCart} />
      </div>
    </header>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'rounded-[7px] bg-[#eaf4ff] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#005db8] transition hover:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]'
          : 'rounded-[7px] px-3.5 py-2.25 text-[13px] font-medium leading-5 text-[#526173] transition hover:bg-[#f4f7fb] hover:text-[#192432] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]'
      }
    >
      {children}
    </Link>
  );
}
