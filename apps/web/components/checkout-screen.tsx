"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart-provider";
import { Icon } from "@/components/icon";
import { artFor, formatPrice } from "@/lib/catalog";
import { emailError, formatDiscount } from "@/lib/checkout";
import { couponFit, droppedCouponMessage } from "@/lib/coupon-fit";
import { lookupCustomer, placeOrder as placeOrderRequest, quoteOrder } from "@/lib/orders-api";
import { countryName, vatLabel, type ShopCustomer, type ShopQuote } from "@/lib/order-record";

const fieldClass =
  "w-full rounded-[7px] border bg-white px-3 py-[9px] text-sm leading-[21px] text-[#192432] outline-none transition placeholder:text-[#526173] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20";

export function CheckoutScreen() {
  const router = useRouter();
  const {
    lines,
    count,
    shownCurrency,
    pricing,
    lineProducts,
    catalogError,
    applyCustomerCurrency,
    releaseCustomerCurrency,
    keepCustomerCurrency,
    clear,
  } = useCart();
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [storedShopper, setShopper] = useState<ShopCustomer | null>(null);
  const [lookupFailure, setLookupFailure] = useState<{ email: string; message: string } | null>(null);
  const [couponDraft, setCouponDraft] = useState("");
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const [quoteState, setQuoteState] = useState<{
    key: string;
    quote: ShopQuote | null;
    message: string | null;
  } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placeMessage, setPlaceMessage] = useState<string | null>(null);
  const lookupTimer = useRef<number | null>(null);
  const lookupGeneration = useRef(0);
  const shopperRef = useRef(storedShopper);
  const [resolvedEmail, setResolvedEmail] = useState<string | null>(null);
  const resolvedEmailRef = useRef<string | null>(null);
  const applyRef = useRef(applyCustomerCurrency);
  const releaseRef = useRef(releaseCustomerCurrency);
  const keepRef = useRef(keepCustomerCurrency);

  useEffect(() => {
    resolvedEmailRef.current = resolvedEmail;
  }, [resolvedEmail]);

  useEffect(() => {
    shopperRef.current = storedShopper;
    applyRef.current = applyCustomerCurrency;
    releaseRef.current = releaseCustomerCurrency;
    keepRef.current = keepCustomerCurrency;
  });

  useEffect(() => {
    return () => keepRef.current();
  }, []);

  const clearAppliedCoupons = useCallback(() => {
    setApplied([]);
    setCouponMessage(null);
  }, []);

  const resolveShopper = useCallback(
    (value: string, generation: number) => {
      if (lookupGeneration.current !== generation) return;
      const normalized = value.trim();
      if (emailError(normalized)) return;
      void lookupCustomer(normalized).then((result) => {
        if (lookupGeneration.current !== generation) return;
        if (result.ok) {
          if (resolvedEmailRef.current && resolvedEmailRef.current !== result.value.email) {
            clearAppliedCoupons();
          }
          resolvedEmailRef.current = result.value.email;
          setResolvedEmail(result.value.email);
          setShopper(result.value);
          setLookupFailure(null);
          applyRef.current(result.value.orderCurrency);
          return;
        }
        if (resolvedEmailRef.current) clearAppliedCoupons();
        resolvedEmailRef.current = null;
        setResolvedEmail(null);
        setShopper(null);
        setLookupFailure({ email: normalized, message: result.message });
        releaseRef.current();
      });
    },
    [clearAppliedCoupons],
  );

  useEffect(() => {
    if (lookupTimer.current != null) {
      window.clearTimeout(lookupTimer.current);
      lookupTimer.current = null;
    }
    if (emailError(email)) {
      releaseRef.current();
      return () => {};
    }
    const normalized = email.trim();
    if (shopperRef.current?.email === normalized) return () => {};
    const generation = lookupGeneration.current + 1;
    lookupGeneration.current = generation;
    lookupTimer.current = window.setTimeout(() => {
      lookupTimer.current = null;
      resolveShopper(email, generation);
    }, 400);
    return () => {
      if (lookupTimer.current != null) {
        window.clearTimeout(lookupTimer.current);
        lookupTimer.current = null;
      }
    };
  }, [email, resolveShopper]);

  const normalizedEmail = email.trim();
  const emailInvalid = emailError(email) != null;
  if (storedShopper && (emailInvalid || storedShopper.email !== normalizedEmail)) setShopper(null);
  if (emailInvalid && normalizedEmail.length === 0 && resolvedEmail) {
    setResolvedEmail(null);
    if (applied.length > 0) setApplied([]);
    if (couponMessage) setCouponMessage(null);
  }
  const activeShopper = !emailInvalid && storedShopper?.email === normalizedEmail ? storedShopper : null;
  const lookupMessage =
    !emailInvalid && lookupFailure?.email === normalizedEmail ? lookupFailure.message : null;
  const lookingUp = !emailInvalid && activeShopper == null && lookupMessage == null;

  const quoteKey =
    activeShopper && lines.length > 0
      ? JSON.stringify({ email: activeShopper.email, lines, applied })
      : null;

  useEffect(() => {
    if (!quoteKey || !activeShopper) return () => {};
    let cancelled = false;
    const key = quoteKey;
    void quoteOrder({
      email: activeShopper.email,
      lines,
      couponCodes: applied,
    }).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setQuoteState({ key, quote: result.value, message: null });
        return;
      }
      setQuoteState({ key, quote: null, message: result.message });
    });
    return () => {
      cancelled = true;
    };
  }, [activeShopper, applied, lines, quoteKey]);

  const productsReady = lines.every((line) => lineProducts.some((product) => product.id === line.productId));
  if (activeShopper && applied.length > 0 && (lines.length === 0 || productsReady)) {
    const kept: string[] = [];
    const dropped: string[] = [];
    for (const code of applied) {
      const coupon = activeShopper.coupons.find((item) => item.code === code);
      const fit = coupon ? couponFit(coupon.category, lines, lineProducts) : "none";
      if (fit === "match") kept.push(code);
      else dropped.push(code);
    }
    if (dropped.length > 0) {
      setApplied(kept);
      setCouponMessage(droppedCouponMessage(dropped));
    }
  }

  const quoting = quoteKey != null && quoteState?.key !== quoteKey;
  const quote = quoteKey == null ? null : quoteState?.key === quoteKey ? quoteState.quote : (quoteState?.quote ?? null);
  const quoteMessage = quoteState?.key === quoteKey ? quoteState.message : null;
  const shopper = activeShopper;

  const summaryUpdating = pricing || quoting;
  const formatMessage = emailTouched || submitAttempted ? emailError(email) : null;
  const emailMessage = formatMessage ?? lookupMessage;
  const canPlace = count > 0 && shopper !== null && quote !== null && !placing;
  const summaryCurrency = quote?.currency ?? shopper?.orderCurrency ?? shownCurrency;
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
  const summaryPending = !quote && lines.length > 0 && summaryLines.every((line) => line.name == null);

  function applyCoupon() {
    const code = couponDraft.trim();
    if (!code) {
      setCouponMessage("Enter a coupon code.");
      return;
    }
    if (!shopper) {
      setCouponMessage("Enter an email that matches one customer.");
      return;
    }
    if (applied.includes(code)) {
      setCouponMessage("This coupon is already applied.");
      return;
    }
    const coupon = shopper.coupons.find((item) => item.code === code);
    if (!coupon) {
      setCouponMessage("This coupon isn't valid.");
      return;
    }
    if (coupon.expired) {
      setCouponMessage("This coupon has expired.");
      return;
    }
    const fit = couponFit(coupon.category, lines, lineProducts);
    if (fit === "loading") {
      setCouponMessage(catalogError ?? "Loading products.");
      return;
    }
    if (fit === "none") {
      setCouponMessage("This coupon doesn't apply to any item in this order.");
      return;
    }
    setApplied((current) => [...current, coupon.code]);
    setCouponDraft("");
    setCouponMessage(null);
  }

  function placeOrder() {
    setSubmitAttempted(true);
    if (emailError(email) || !shopper || !quote || placing) return;
    setPlacing(true);
    setPlaceMessage(null);
    void placeOrderRequest({
      email: shopper.email,
      lines,
      couponCodes: applied,
    }).then((result) => {
      setPlacing(false);
      if (!result.ok) {
        setPlaceMessage(result.message);
        return;
      }
      clear();
      router.push(`/orders/${result.value.id}`);
    });
  }

  return (
    <section className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7 xl:px-14">
      <Link
        href="/"
        className="flex w-fit items-center gap-2 rounded-[7px] text-[13px] font-semibold leading-5 text-[#005db8] transition hover:text-[#004e9a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
      >
        <Icon name="back" alt="" />
        Back to shop
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-4xl sm:leading-[43px]">
          Checkout
        </h1>
        <p className="text-[15px] leading-[22px] text-[#526173]">
          Enter your details and review the total before placing your order.
        </p>
      </div>

      <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
            <h2 className="text-[19px] font-bold leading-[26px]">Customer details</h2>
            <div className="flex flex-col gap-[5px]">
              <label htmlFor="email" className="text-[13px] font-semibold leading-5">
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
                  className={`${fieldClass} pr-10 ${emailMessage ? "border-[#b73a4a]" : "border-[#dce3ec] hover:border-[#b7c3d1]"}`}
                />
                {lookingUp ? (
                  <span
                    className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
                    role="status"
                    aria-label="Looking up customer"
                  >
                    <span className="block size-4 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
                  </span>
                ) : null}
              </div>
              <p className={`text-xs leading-[18px] ${emailMessage ? "text-[#9e2134]" : "text-[#526173]"}`}>
                {emailMessage ??
                  (lookingUp
                    ? "Looking up customer…"
                    : shopper
                      ? shopper.name
                      : "Enter the email address for this order.")}
              </p>
            </div>
            {shopper ? (
              <div className="flex flex-col gap-[5px]">
                <p className="text-[13px] font-semibold leading-5">Delivery country</p>
                <p className="text-sm leading-[21px] text-[#192432]">{countryName[shopper.deliveryCountry]}</p>
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
            <h2 className="text-[19px] font-bold leading-[26px]">Discount coupon</h2>
            <form
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                applyCoupon();
              }}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
                <label htmlFor="coupon" className="text-[13px] font-semibold leading-5">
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
                  className={`${fieldClass} ${couponMessage ? "border-[#b73a4a]" : "border-[#dce3ec] hover:border-[#b7c3d1]"}`}
                />
              </div>
              <button
                type="submit"
                className="w-full cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] sm:w-auto"
              >
                Apply
              </button>
            </form>
            {couponMessage ? (
              <p className="text-[13px] font-semibold leading-5 text-[#9e2134]">{couponMessage}</p>
            ) : null}
            {applied.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {applied.map((code, index) => {
                  const coupon = shopper?.coupons.find((item) => item.code === code);
                  return (
                    <li
                      key={code}
                      className="flex items-center justify-between gap-3 rounded-[7px] bg-[#f4f7fb] px-3 py-2"
                    >
                      <p className="min-w-0 text-[13px] font-semibold leading-5 break-words text-[#24643d]">
                        {index + 1}. {code}
                        {coupon
                          ? ` · ${coupon.discountPercentage}% off ${coupon.category ?? "every item"}`
                          : ""}
                      </p>
                      <button
                        type="button"
                        onClick={() => setApplied((current) => current.filter((item) => item !== code))}
                        className="cursor-pointer rounded-[5px] px-1 text-xs font-semibold text-[#005db8] transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs leading-[18px] text-[#526173]">
                Add one or more coupons. Each one applies to the amount left after the previous coupon.
              </p>
            )}
          </section>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-[15px] rounded-[10px] border border-[#dce3ec] bg-white p-5 sm:p-[22px] lg:w-[420px]">
          <h2 className="text-[21px] font-bold leading-7">Order summary</h2>
          <div className="relative flex flex-col gap-[15px]">
            {lines.length === 0 ? (
              <p className="text-sm leading-[21px] text-[#526173]">Your cart is empty.</p>
            ) : summaryPending ? (
              <p className="text-sm leading-[21px] text-[#526173]">
                {catalogError ?? (pricing ? "Loading products." : "These products are unavailable.")}
              </p>
            ) : (
              summaryLines.map((line) => {
                const art = artFor(line.productId);
                return (
                  <div key={line.productId} className="flex items-center gap-2.5">
                    <div
                      className="flex h-[42px] w-[50px] items-center justify-center rounded-lg"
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
                      <p className="text-sm font-semibold leading-[21px]">
                        {line.name ?? "This product is unavailable."}
                      </p>
                      <p className="text-xs leading-[18px] text-[#526173]">Qty {line.quantity}</p>
                    </div>
                    {line.amountMinor != null ? (
                      <p className="shrink-0 text-sm font-semibold leading-[21px]">
                        {formatPrice(line.amountMinor / 100, summaryCurrency)}
                      </p>
                    ) : null}
                  </div>
                );
              })
            )}
            <div className="h-px bg-[#dce3ec]" />
            <div className="flex flex-col gap-[15px]">
              <SummaryLine
                label="Subtotal"
                value={formatPrice(
                  (quote
                    ? quote.lines.reduce((sum, line) => sum + line.unitNetMinor * line.quantity, 0)
                    : Math.round(
                        lines.reduce((sum, line) => {
                          const product = lineProducts.find((item) => item.id === line.productId);
                          return sum + (product ? product.unitNetMinor * line.quantity : 0);
                        }, 0),
                      )) / 100,
                  summaryCurrency,
                )}
              />
              <SummaryLine
                label="Discount"
                value={formatDiscount((quote?.discountTotalMinor ?? 0) / 100, summaryCurrency)}
              />
              {quote ? (
                <>
                  <SummaryLine
                    label={vatLabel(quote.deliveryCountry, quote.vatRatePercent)}
                    value={formatPrice(quote.vatTotalMinor / 100, summaryCurrency)}
                  />
                  <div className="h-px bg-[#dce3ec]" />
                  <div className="flex items-center justify-between">
                    <p className="text-[17px] font-semibold leading-6">Total payable</p>
                    <p className="text-2xl font-bold leading-[31px]">
                      {formatPrice(quote.totalPayableMinor / 100, summaryCurrency)}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-xs leading-[18px] text-[#526173]">
                  {quoteMessage ?? "VAT and the total payable appear when the email matches one customer."}
                </p>
              )}
            </div>
            {summaryUpdating ? (
              <div
                className="absolute inset-0 z-10 flex items-center justify-center bg-white/80"
                role="status"
                aria-label="Calculating new total"
              >
                <span className="size-5 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
              </div>
            ) : null}
          </div>
          <button
            type="button"
            disabled={!canPlace}
            onClick={placeOrder}
            className={
              canPlace
                ? "flex w-full cursor-pointer items-center justify-center rounded-[7px] bg-[#005db8] px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                : "flex w-full cursor-not-allowed items-center justify-center rounded-[7px] bg-[#e8edf3] px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#526173]"
            }
          >
            {placing ? "Placing order…" : "Place order"}
          </button>
          <p className={`text-xs leading-[18px] ${placeMessage || quoteMessage ? "text-[#9e2134]" : "text-[#526173]"}`}>
            {count === 0
              ? "Add a product before placing your order."
              : placeMessage
                ? placeMessage
                : quoteMessage
                  ? quoteMessage
                  : emailMessage
                    ? emailMessage
                    : shopper
                      ? "You’ll have 10 minutes to complete the simulated payment after placing your order."
                      : "Enter an email that matches one customer to place your order."}
          </p>
        </aside>
      </div>
    </section>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm leading-[21px]">
      <p className="text-[#526173]">{label}</p>
      <p className="font-medium text-[#192432]">{value}</p>
    </div>
  );
}
