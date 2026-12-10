'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/cart-provider';
import { invalidateOrderListView } from '@/hooks/use-order-list-version';
import { artFor, formatPrice } from '@/lib/catalog';
import { emailError, formatDiscount } from '@/lib/checkout';
import { couponFit, droppedCouponMessage } from '@/lib/coupon-fit';
import {
  lookupCustomer,
  placeOrder as placeOrderRequest,
  quoteOrder,
  type ApiResult,
} from '@/lib/orders-api';
import {
  countryName,
  vatLabel,
  type ShopCustomer,
  type ShopQuote,
} from '@/lib/order-record';

const fieldClass =
  'w-full rounded-[7px] border bg-white px-3 py-2.25 text-sm leading-5.25 text-[#192432] outline-none transition placeholder:text-[#526173] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20';

export function CheckoutScreen() {
  const router = useRouter();
  const {
    lines,
    count,
    shownCurrency,
    pricing,
    lineProducts,
    catalogError,
    retryPricing,
    applyCustomerCurrency,
    releaseCustomerCurrency,
    keepCustomerCurrency,
    clear,
  } = useCart();
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [lookup, setLookup] = useState<{
    email: string;
    result: ApiResult<ShopCustomer> | null;
  }>({ email: '', result: null });
  const [couponDraft, setCouponDraft] = useState('');
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const [quoteState, setQuoteState] = useState<{
    key: string | null;
    result: ApiResult<ShopQuote> | null;
    previous: ShopQuote | null;
  }>({ key: null, result: null, previous: null });
  const [placing, setPlacing] = useState(false);
  const [placeMessage, setPlaceMessage] = useState<string | null>(null);
  const placingRef = useRef(false);
  const matchedEmail = useRef<string | null>(null);

  const normalizedEmail = email.trim();
  const emailInvalid = emailError(email) != null;
  if (lookup.email !== normalizedEmail) {
    setLookup({ email: normalizedEmail, result: null });
    if (!normalizedEmail) {
      setApplied([]);
      setCouponMessage(null);
    }
  }

  useLayoutEffect(() => () => keepCustomerCurrency(), [keepCustomerCurrency]);

  useLayoutEffect(() => {
    if (emailInvalid) {
      if (!normalizedEmail) matchedEmail.current = null;
      releaseCustomerCurrency();
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void lookupCustomer(normalizedEmail)
        .catch(() => ({ ok: false as const, message: 'Customer lookup is unavailable right now.' }))
        .then((result) => {
          if (cancelled) return;
          if (matchedEmail.current && (!result.ok || matchedEmail.current !== result.value.email)) {
            setApplied([]);
            setCouponMessage(null);
          }
          matchedEmail.current = result.ok ? result.value.email : null;
          setLookup({ email: normalizedEmail, result });
          if (result.ok) applyCustomerCurrency(result.value.orderCurrency);
          else releaseCustomerCurrency();
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedEmail, emailInvalid, applyCustomerCurrency, releaseCustomerCurrency]);

  const lookupResult = !emailInvalid && lookup.email === normalizedEmail ? lookup.result : null;
  const shopper = lookupResult?.ok ? lookupResult.value : null;
  const lookupMessage = lookupResult?.ok === false ? lookupResult.message : null;
  const lookingUp = !emailInvalid && lookupResult == null;
  const productsReady = lines.every((line) =>
    lineProducts.some((product) => product.id === line.productId),
  );
  if (
    shopper &&
    applied.length > 0 &&
    (lines.length === 0 || productsReady)
  ) {
    const kept: string[] = [];
    const dropped: string[] = [];
    for (const code of applied) {
      const coupon = shopper.coupons.find((item) => item.code === code);
      const fit = coupon
        ? couponFit(coupon.category, lines, lineProducts)
        : 'none';
      if (fit === 'match') kept.push(code);
      else dropped.push(code);
    }
    if (dropped.length > 0) {
      setApplied(kept);
      setCouponMessage(droppedCouponMessage(dropped));
    }
  }

  const shopperEmail = shopper?.email;
  const orderRequest = useMemo(
    () => shopperEmail && lines.length > 0 ? { email: shopperEmail, lines, couponCodes: applied } : null,
    [shopperEmail, lines, applied],
  );
  const quoteKey = orderRequest ? JSON.stringify(orderRequest) : null;
  if (quoteState.key !== quoteKey) {
    setQuoteState({
      key: quoteKey,
      result: null,
      previous: quoteState.result?.ok ? quoteState.result.value : quoteState.previous,
    });
  }
  useLayoutEffect(() => {
    if (!orderRequest) return undefined;
    let cancelled = false;
    void quoteOrder(orderRequest)
      .catch(() => ({ ok: false as const, message: 'The total could not be calculated.' }))
      .then((result) => {
        if (!cancelled) setQuoteState({ key: quoteKey, result, previous: null });
      });
    return () => { cancelled = true; };
  }, [orderRequest, quoteKey]);

  const currentQuote = quoteState.key === quoteKey ? quoteState.result : null;
  const quoting = quoteKey != null && currentQuote == null;
  const quote = currentQuote?.ok ? currentQuote.value : quoting ? quoteState.previous : null;
  const quoteMessage = currentQuote?.ok === false ? currentQuote.message : null;

  const summaryUpdating = pricing || quoting;
  const formatMessage =
    emailTouched || submitAttempted ? emailError(email) : null;
  const emailMessage = formatMessage ?? lookupMessage;
  const placeSignature = JSON.stringify([email, lines, applied]);
  const [placeAttempt, setPlaceAttempt] = useState({ signature: placeSignature, key: null as string | null });
  if (placeAttempt.signature !== placeSignature) {
    setPlaceAttempt({ signature: placeSignature, key: null });
    setPlaceMessage(null);
  }
  const canPlace = orderRequest !== null && currentQuote?.ok === true && !placing;
  const summaryCurrency =
    quote?.currency ?? shownCurrency;
  const summaryLines = quote
    ? quote.lines.map((line) => ({
        productId: line.productId,
        name: line.productName,
        quantity: line.quantity,
        amountMinor: line.unitNetMinor * line.quantity,
      }))
    : lines.map((line) => {
        const product = lineProducts.find((item) => item.id === line.productId);
        return {
          productId: line.productId,
          name: product?.name ?? null,
          quantity: line.quantity,
          amountMinor: product ? product.unitNetMinor * line.quantity : null,
        };
      });
  const summaryPending =
    !quote &&
    lines.length > 0 &&
    summaryLines.every((line) => line.name == null);
  const subtotal = summaryLines.every((line) => line.amountMinor != null)
    ? formatPrice(summaryLines.reduce((sum, line) => sum + (line.amountMinor ?? 0), 0) / 100, summaryCurrency)
    : 'Unavailable';

  function applyCoupon() {
    const code = couponDraft.trim();
    if (!code) {
      setCouponMessage('Enter a coupon code.');
      return;
    }
    if (!shopper) {
      setCouponMessage('Enter an email that matches one customer.');
      return;
    }
    if (applied.includes(code)) {
      setCouponMessage('This coupon is already applied.');
      return;
    }
    const coupon = shopper.coupons.find((item) => item.code === code);
    if (!coupon) {
      setCouponMessage("This coupon isn't valid.");
      return;
    }
    if (coupon.expired) {
      setCouponMessage('This coupon has expired.');
      return;
    }
    const fit = couponFit(coupon.category, lines, lineProducts);
    if (fit === 'loading') {
      setCouponMessage(catalogError ?? 'Loading products.');
      return;
    }
    if (fit === 'none') {
      setCouponMessage("This coupon doesn't apply to any item in this order.");
      return;
    }
    setApplied((current) => [...current, coupon.code]);
    setCouponDraft('');
    setCouponMessage(null);
  }

  function placeOrder() {
    setSubmitAttempted(true);
    if (!canPlace || !orderRequest || placingRef.current) return;
    placingRef.current = true;
    setPlacing(true);
    setPlaceMessage(null);
    const key = placeAttempt.key ?? crypto.randomUUID();
    if (!placeAttempt.key) setPlaceAttempt({ signature: placeSignature, key });
    void placeOrderRequest({
      ...orderRequest,
      idempotencyKey: key,
    }).catch(() => ({ ok: false as const, message: 'The order could not be placed.' })).then((result) => {
      placingRef.current = false;
      setPlacing(false);
      if (!result.ok) {
        setPlaceMessage(result.message);
        return;
      }
      invalidateOrderListView();
      clear();
      router.push(`/orders/${result.value.id}`);
    });
  }

  return (
    <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
          <h2 className="text-[19px] font-bold leading-6.5">
            Customer details
          </h2>
          <div className="flex flex-col gap-1.25">
            <label
              htmlFor="email"
              className="text-[13px] font-semibold leading-5"
            >
              Email address
            </label>
            <div className="relative">
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                aria-invalid={emailMessage ? true : undefined}
                aria-busy={lookingUp || undefined}
                onChange={(event) => setEmail(event.target.value)}
                onBlur={() => setEmailTouched(true)}
                placeholder="name@domain.com"
                className={`${fieldClass} pr-10 ${emailMessage ? 'border-[#b73a4a]' : 'border-[#dce3ec] hover:border-[#b7c3d1]'}`}
              />
              {lookingUp ? (
                <output
                  className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
                  aria-label="Looking up customer"
                >
                  <span className="block size-4 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
                </output>
              ) : null}
            </div>
            <p
              className={`text-xs leading-4.5 ${emailMessage ? 'text-[#9e2134]' : 'text-[#526173]'}`}
            >
              {emailMessage ??
                (lookingUp
                  ? 'Looking up customer…'
                  : shopper
                    ? shopper.name
                    : 'Enter the email address for this order.')}
            </p>
          </div>
          {shopper ? (
            <div className="flex flex-col gap-1.25">
              <p className="text-[13px] font-semibold leading-5">
                Delivery country
              </p>
              <p className="text-sm leading-5.25 text-[#192432]">
                {countryName[shopper.deliveryCountry]}
              </p>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
          <h2 className="text-[19px] font-bold leading-6.5">
            Discount coupon
          </h2>
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              applyCoupon();
            }}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1.25">
              <label
                htmlFor="coupon"
                className="text-[13px] font-semibold leading-5"
              >
                Coupon code
              </label>
              <input
                id="coupon"
                value={couponDraft}
                aria-invalid={couponMessage ? true : undefined}
                onChange={(event) => {
                  setCouponDraft(event.target.value);
                  setCouponMessage(null);
                }}
                placeholder="FURN10"
                className={`${fieldClass} ${couponMessage ? 'border-[#b73a4a]' : 'border-[#dce3ec] hover:border-[#b7c3d1]'}`}
              />
            </div>
            <button
              type="submit"
              className="w-full cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] sm:w-auto"
            >
              Apply
            </button>
          </form>
          {couponMessage ? (
            <p className="text-[13px] font-semibold leading-5 text-[#9e2134]">
              {couponMessage}
            </p>
          ) : null}
          {applied.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {applied.map((code, index) => {
                const coupon = shopper?.coupons.find(
                  (item) => item.code === code,
                );
                return (
                  <li
                    key={code}
                    className="flex items-center justify-between gap-3 rounded-[7px] bg-[#f4f7fb] px-3 py-2"
                  >
                    <p className="min-w-0 text-[13px] font-semibold leading-5 wrap-break-word text-[#24643d]">
                      {index + 1}. {code}
                      {coupon
                        ? ` · ${coupon.discountPercentage}% off ${coupon.category ?? 'every item'}`
                        : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setApplied((current) =>
                          current.filter((item) => item !== code),
                        )
                      }
                      className="cursor-pointer rounded-[5px] px-1 text-xs font-semibold text-[#005db8] transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs leading-4.5 text-[#526173]">
              Add one or more coupons. Each one applies to the amount left after
              the previous coupon.
            </p>
          )}
        </section>
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5 sm:p-5.5 lg:w-105">
        <h2 className="text-[21px] font-bold leading-7">Order summary</h2>
        <div className="relative flex flex-col gap-3.75">
          {lines.length === 0 ? (
            <p className="text-sm leading-5.25 text-[#526173]">
              Your cart is empty.
            </p>
          ) : summaryPending ? (
            <p className="text-sm leading-5.25 text-[#526173]">
              {catalogError ??
                (pricing
                  ? 'Loading products.'
                  : 'These products are unavailable.')}
            </p>
          ) : (
            summaryLines.map((line) => {
              const art = artFor(line.productId);
              return (
                <div key={line.productId} className="flex items-center gap-2.5">
                  <div
                    className="flex h-10.5 w-12.5 items-center justify-center rounded-lg"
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
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-5.25">
                      {line.name ?? 'This product is unavailable.'}
                    </p>
                    <p className="text-xs leading-4.5 text-[#526173]">
                      Qty {line.quantity}
                    </p>
                  </div>
                  {line.amountMinor != null ? (
                    <p className="shrink-0 text-sm font-semibold leading-5.25">
                      {formatPrice(line.amountMinor / 100, summaryCurrency)}
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
          <div className="h-px bg-[#dce3ec]" />
          <div className="flex flex-col gap-3.75">
            <SummaryLine label="Subtotal" value={subtotal} />
            <SummaryLine
              label="Discount"
              value={formatDiscount(
                (quote?.discountTotalMinor ?? 0) / 100,
                summaryCurrency,
              )}
            />
            {quote ? (
              <>
                <SummaryLine
                  label={vatLabel(quote.deliveryCountry, quote.vatRatePercent)}
                  value={formatPrice(
                    quote.vatTotalMinor / 100,
                    summaryCurrency,
                  )}
                />
                <div className="h-px bg-[#dce3ec]" />
                <div className="flex items-center justify-between">
                  <p className="text-[17px] font-semibold leading-6">
                    Total payable
                  </p>
                  <p className="text-2xl font-bold leading-7.75">
                    {formatPrice(
                      quote.totalPayableMinor / 100,
                      summaryCurrency,
                    )}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs leading-4.5 text-[#526173]">
                {quoteMessage ??
                  'VAT and the total payable appear when the email matches one customer.'}
              </p>
            )}
          </div>
          {summaryUpdating ? (
            <output
              className="absolute inset-0 z-10 flex items-center justify-center bg-white/80"
              aria-label="Calculating new total"
            >
              <span className="size-5 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
            </output>
          ) : null}
        </div>
        {catalogError ? (
          <button type="button" className="w-fit text-[13px] font-semibold text-[#005db8]" onClick={retryPricing}>
            Retry prices
          </button>
        ) : null}
        <button
          type="button"
          disabled={!canPlace}
          onClick={placeOrder}
          className={
            canPlace
              ? 'flex w-full cursor-pointer items-center justify-center rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]'
              : 'flex w-full cursor-not-allowed items-center justify-center rounded-[7px] bg-[#e8edf3] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#526173]'
          }
        >
          {placing ? 'Placing order…' : 'Place order'}
        </button>
        <p
          className={`text-xs leading-4.5 ${placeMessage || quoteMessage ? 'text-[#9e2134]' : 'text-[#526173]'}`}
        >
          {count === 0
            ? 'Add a product before placing your order.'
            : placeMessage
              ? placeMessage
              : quoteMessage
                ? quoteMessage
                : emailMessage
                  ? emailMessage
                  : shopper
                    ? 'You’ll have 10 minutes to complete the simulated payment after placing your order.'
                    : 'Enter an email that matches one customer to place your order.'}
        </p>
      </aside>
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm leading-5.25">
      <p className="text-[#526173]">{label}</p>
      <p className="font-medium text-[#192432]">{value}</p>
    </div>
  );
}
