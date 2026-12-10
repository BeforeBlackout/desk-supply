"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CartDrawer, CartToastStack } from "@/components/cart-drawer";
import { useCart } from "@/components/cart-provider";
import { Icon } from "@/components/icon";
import { currencies, type CurrencyCode } from "@/lib/catalog";

export function AppShell({
  active,
  showCart = true,
  children,
}: {
  active: "shop" | "orders" | null;
  showCart?: boolean;
  children: ReactNode;
}) {
  const { count, drawerOpen, toasts } = useCart();

  return (
    <div className="relative min-h-screen">
      <div className="mx-auto min-h-screen w-full max-w-[1280px]" inert={drawerOpen}>
        <SiteHeader active={active} cartCount={count} showCart={showCart} />
        {children}
      </div>
      {drawerOpen ? <CartDrawer /> : null}
      <CartToastStack toasts={toasts} />
    </div>
  );
}

export function SiteHeader({
  active,
  cartCount,
  showCart,
}: {
  active: "shop" | "orders" | null;
  cartCount: number;
  showCart: boolean;
}) {
  return (
    <header className="border-b border-[#dce3ec] bg-white">
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-3 px-4 py-3 sm:grid-cols-[1fr_auto_1fr] sm:px-8 sm:py-3.5 xl:px-14">
        <Link
          href="/"
          className="flex w-fit items-center gap-[9px] rounded-lg transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          <span className="flex shrink-0 rounded-lg bg-[#122940] p-[7px]">
            <Icon name="bag" alt="" />
          </span>
          <span className="text-[17px] font-bold leading-6 text-[#192432] sm:text-[19px] sm:leading-[26px]">
            Desk Supply
          </span>
        </Link>
        <nav className="col-span-2 flex items-center justify-center gap-1 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <NavLink href="/" active={active === "shop"}>
            Shop
          </NavLink>
          <NavLink href="/orders" active={active === "orders"}>
            Orders
          </NavLink>
        </nav>
        <div className="relative z-10 col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-2 sm:col-start-3">
          <CurrencySwitch />
          {showCart ? <CartLink cartCount={cartCount} /> : null}
        </div>
      </div>
    </header>
  );
}

function CurrencySwitch() {
  const { currency, setCurrency, currencyLocked } = useCart();

  return (
    <div
      role="group"
      title={currencyLocked ? `Customer's preference is ${currency}` : undefined}
      aria-label={
        currencyLocked ? `Currency locked to the customer's preference, ${currency}` : "Currency"
      }
      className={
        currencyLocked
          ? "flex cursor-not-allowed rounded-[7px] border border-[#dce3ec] bg-[#f4f7fb] p-0.5"
          : "flex rounded-[7px] border border-[#dce3ec] bg-white p-0.5"
      }
    >
      {currencies.map((code) => (
        <CurrencyButton
          key={code}
          code={code}
          selected={currency === code}
          disabled={currencyLocked}
          onSelect={setCurrency}
        />
      ))}
    </div>
  );
}

function CurrencyButton({
  code,
  selected,
  disabled,
  onSelect,
}: {
  code: CurrencyCode;
  selected: boolean;
  disabled: boolean;
  onSelect: (currency: CurrencyCode) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Show prices in ${code}`}
      disabled={disabled}
      onClick={() => onSelect(code)}
      className={
        disabled
          ? `pointer-events-none cursor-not-allowed rounded-[5px] px-2.5 py-[7px] text-[13px] font-semibold leading-5 ${selected ? "bg-[#9bb8d4] text-white" : "text-[#9bb8d4]"}`
          : selected
            ? "cursor-pointer rounded-[5px] bg-[#eaf4ff] px-2.5 py-[7px] text-[13px] font-semibold leading-5 text-[#005db8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
            : "cursor-pointer rounded-[5px] px-2.5 py-[7px] text-[13px] font-semibold leading-5 text-[#526173] transition hover:bg-[#f4f7fb] hover:text-[#192432] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
      }
    >
      {code}
    </button>
  );
}

function CartLink({ cartCount }: { cartCount: number }) {
  const { openDrawer } = useCart();

  return (
    <button
      type="button"
      data-cart-trigger
      onClick={openDrawer}
      className="flex shrink-0 cursor-pointer items-center gap-2 rounded-[7px] border border-[#dce3ec] bg-white px-3 py-2 transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
    >
      <Icon name="cart" alt="" />
      <span className="text-[13px] font-semibold leading-5 text-[#192432]">Cart ({cartCount})</span>
    </button>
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
      className={
        active
          ? "rounded-[7px] bg-[#eaf4ff] px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#005db8] transition hover:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
          : "rounded-[7px] px-3.5 py-[9px] text-[13px] font-medium leading-5 text-[#526173] transition hover:bg-[#f4f7fb] hover:text-[#192432] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
      }
    >
      {children}
    </Link>
  );
}
