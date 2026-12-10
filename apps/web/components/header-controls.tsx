'use client';

import { useCart } from '@/components/cart-provider';
import { Icon } from '@/components/icon';
import { currencies, type CurrencyCode } from '@/lib/catalog';

export function HeaderControls({ showCart }: { showCart: boolean }) {
  const { count } = useCart();

  return (
    <div className="relative z-10 col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-2 sm:col-start-3">
      <CurrencySwitch />
      {showCart ? <CartLink cartCount={count} /> : null}
    </div>
  );
}

function CurrencySwitch() {
  const { currency, setCurrency, currencyLocked } = useCart();

  const label = currencyLocked
    ? `Currency locked to the customer's preference, ${currency}`
    : 'Currency';

  return (
    <fieldset
      title={
        currencyLocked ? `Customer's preference is ${currency}` : undefined
      }
      className={
        currencyLocked
          ? 'm-0 flex min-w-0 cursor-not-allowed rounded-[7px] border border-[#dce3ec] bg-[#f4f7fb] p-0.5'
          : 'm-0 flex min-w-0 rounded-[7px] border border-[#dce3ec] bg-white p-0.5'
      }
    >
      <legend className="sr-only">{label}</legend>
      {currencies.map((code) => (
        <CurrencyButton
          key={code}
          code={code}
          selected={currency === code}
          disabled={currencyLocked}
          onSelect={setCurrency}
        />
      ))}
    </fieldset>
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
          ? `pointer-events-none cursor-not-allowed rounded-[5px] px-2.5 py-1.75 text-[13px] font-semibold leading-5 ${selected ? 'bg-[#9bb8d4] text-white' : 'text-[#9bb8d4]'}`
          : selected
            ? 'cursor-pointer rounded-[5px] bg-[#eaf4ff] px-2.5 py-1.75 text-[13px] font-semibold leading-5 text-[#005db8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]'
            : 'cursor-pointer rounded-[5px] px-2.5 py-1.75 text-[13px] font-semibold leading-5 text-[#526173] transition hover:bg-[#f4f7fb] hover:text-[#192432] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]'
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
      <span className="text-[13px] font-semibold leading-5 text-[#192432]">
        Cart ({cartCount})
      </span>
    </button>
  );
}
