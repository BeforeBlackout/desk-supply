"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { useCart, type Toast } from "@/components/cart-provider";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { formatPrice } from "@/lib/catalog";

const controlClass =
  "flex size-6 cursor-pointer items-center justify-center rounded-[5px] border border-[#dce3ec] bg-[#f4f7fb] transition hover:border-[#005db8] hover:bg-[#eaf4ff] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]";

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
            entries.map(({ id, name, quantity, amount, art }) => (
              <div key={id} className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-15.5 w-17.5 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: art.artBackground }}
                  >
                    {art.art ? (
                      <Image
                        src={art.thumb ?? art.art}
                        alt=""
                        width={art.thumbWidth ?? art.artWidth ?? 50}
                        height={art.thumbHeight ?? art.artHeight ?? 27}
                        unoptimized
                      />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.25">
                    <p className="text-sm font-semibold leading-5.25 text-[#192432]">
                      {name}
                    </p>
                    <div className="flex items-center gap-2 text-xs font-medium leading-4.5 text-[#005db8]">
                      <button
                        type="button"
                        className={controlClass}
                        aria-label={`Decrease ${name} quantity`}
                        onClick={() => decrement(id)}
                      >
                        −
                      </button>
                      <span className="min-w-4 text-center tabular-nums">{quantity}</span>
                      <button
                        type="button"
                        className={controlClass}
                        aria-label={`Increase ${name} quantity`}
                        onClick={() => increment(id)}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="cursor-pointer rounded-[5px] px-1 transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                        onClick={() => remove(id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  {pricing ? (
                    <PriceSpinner />
                  ) : amount == null ? (
                    <p className="shrink-0 text-xs text-[#526173]">Price unavailable</p>
                  ) : (
                    <p className="shrink-0 text-sm font-semibold leading-5.25 text-[#192432]">
                      {amount}
                    </p>
                  )}
                </div>
                <div className="h-px bg-[#dce3ec]" />
              </div>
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
              <p className="text-[22px] font-bold leading-7.25">{formatPrice(subtotal, shownCurrency)}</p>
            )}
          </div>
          {catalogError ? (
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <p role="alert" className="text-[#9e2134]">{catalogError}</p>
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

function PriceSpinner() {
  return (
    <output className="inline-flex h-5.75 shrink-0 items-center" aria-label="Updating price">
      <span className="size-3 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
    </output>
  );
}

const TOAST_STEP = 46;

export function CartToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-4 left-1/2 z-50">
      {toasts.map((toast, index) => (
        <output
          key={toast.id}
          style={{
            transform: `translateX(-50%) translateY(${index * TOAST_STEP}px)`,
            zIndex: toasts.length - index,
          }}
          className="absolute top-0 left-1/2 block max-w-[calc(100vw-2rem)] rounded-[7px] border border-[#dce3ec] bg-white px-4 py-2.5 text-center text-[13px] font-semibold leading-5 text-[#192432] shadow-[0_8px_24px_rgba(20,34,55,0.12)] transition-transform duration-300 ease-out sm:whitespace-nowrap"
        >
          {toast.message}
        </output>
      ))}
    </div>
  );
}
