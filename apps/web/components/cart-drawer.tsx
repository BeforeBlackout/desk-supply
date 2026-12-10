"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { CartLineRow, PriceSpinner } from "@/components/cart-line-row";
import { Icon } from "@/components/icon";
import { useCart } from "@/components/cart-provider";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { formatPrice } from "@/lib/catalog";

const clearLinkClass =
  "cursor-pointer rounded-[5px] text-[13px] font-medium leading-5 text-[#526173] transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]";

export function CartDrawer() {
  const {
    entries,
    count,
    subtotal,
    shownCurrency,
    pricing,
    catalogError,
    retryPricing,
    closeDrawer,
    increment,
    decrement,
    remove,
    clear,
  } = useCart();
  const panelRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const cancelClearRef = useRef<HTMLButtonElement>(null);
  const confirmWasOpen = useRef(false);
  const [confirmClear, setConfirmClear] = useState(false);
  if (count === 0 && confirmClear) setConfirmClear(false);
  const itemLabel = `${count} ${count === 1 ? "item" : "items"}`;

  useFocusTrap(panelRef, {
    initialFocusRef: closeRef,
    returnFocusSelector: "[data-cart-trigger]",
  });

  useLayoutEffect(() => {
    if (confirmClear) {
      confirmWasOpen.current = true;
      cancelClearRef.current?.focus();
      return;
    }
    if (!confirmWasOpen.current) return;
    confirmWasOpen.current = false;
    clearRef.current?.focus();
  }, [confirmClear]);

  function handleClose() {
    setConfirmClear(false);
    closeDrawer();
  }

  function handleConfirmClear() {
    clear();
    setConfirmClear(false);
    closeDrawer();
  }

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="fixed inset-0 z-20 cursor-pointer bg-[#142237]/32"
        onClick={handleClose}
      />
      <dialog
        ref={panelRef}
        open
        aria-modal="true"
        aria-label="Your cart"
        className="fixed inset-y-0 left-auto right-[max(0px,calc((100vw-1280px)/2))] z-30 m-0 flex h-auto max-h-none w-full max-w-109.5 flex-col border-0 bg-white p-5 text-[#192432] shadow-[-12px_0_32px_rgba(20,34,55,0.08)] sm:p-7"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold leading-8 text-[#192432] sm:text-[27px] sm:leading-8.5">
            Your cart
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close cart"
            onClick={handleClose}
            className="cursor-pointer rounded-[7px] bg-[#f4f7fb] p-2 transition hover:bg-[#eaf4ff] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
          >
            <Icon name="close" alt="" />
          </button>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium leading-5 text-[#526173]">{itemLabel}</p>
          {count > 0 ? (
            confirmClear ? (
              <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[13px] font-medium leading-5">
                <span className="text-[#526173]">Clear all items?</span>
                <button
                  ref={cancelClearRef}
                  type="button"
                  className={clearLinkClass}
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="cursor-pointer rounded-[5px] text-[13px] font-semibold leading-5 text-[#9e2134] transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                  onClick={handleConfirmClear}
                >
                  Clear
                </button>
              </div>
            ) : (
              <button
                ref={clearRef}
                type="button"
                className={clearLinkClass}
                onClick={() => setConfirmClear(true)}
              >
                Clear cart
              </button>
            )
          ) : null}
        </div>
        <div className="mt-5 h-px bg-[#dce3ec]" />
        <div className="mt-5 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
          {entries.length === 0 ? (
            <p className="text-sm leading-5.25 text-[#526173]">Your cart is empty.</p>
          ) : (
            entries.map((entry) => (
              <CartLineRow
                key={entry.id}
                entry={entry}
                pricing={pricing}
                onIncrement={increment}
                onDecrement={decrement}
                onRemove={remove}
              />
            ))
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <div className="flex items-center justify-between text-[#192432]">
            <p className="text-base font-semibold leading-5.75">Subtotal</p>
            {pricing ? (
              <PriceSpinner />
            ) : subtotal == null ? (
              <p className="text-sm font-semibold">Unavailable</p>
            ) : (
              <p className="text-[22px] font-bold leading-7.25">
                {formatPrice(subtotal, shownCurrency)}
              </p>
            )}
          </div>
          {catalogError ? (
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <p role="alert" className="text-[#9e2134]">
                {catalogError}
              </p>
              <button type="button" className={clearLinkClass} onClick={retryPricing}>
                Retry prices
              </button>
            </div>
          ) : null}
          <p className="text-[13px] leading-5 text-[#526173]">
            Discounts and VAT are calculated at checkout.
          </p>
          {count === 0 ? (
            <span
              aria-disabled="true"
              className="flex w-full cursor-not-allowed items-center justify-center rounded-[7px] bg-[#9bb8d4] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-white"
            >
              Go to checkout
            </span>
          ) : (
            <Link
              href="/checkout"
              className="flex w-full items-center justify-center rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
            >
              Go to checkout
            </Link>
          )}
          <button
            type="button"
            onClick={handleClose}
            className="flex w-full cursor-pointer items-center justify-center rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
          >
            Continue shopping
          </button>
        </div>
      </dialog>
    </>
  );
}
