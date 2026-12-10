"use client";

import { Suspense, useEffectEvent, useLayoutEffect, useRef } from "react";
import { useCart } from "@/components/cart-provider";
import { CheckoutCouponCard } from "@/components/checkout-coupon-card";
import { CheckoutCustomerCard } from "@/components/checkout-customer-card";
import { CheckoutSummary } from "@/components/checkout-summary";
import { PlaceAttemptHydrator } from "@/components/place-attempt-hydrator";
import { useCheckoutCoupons } from "@/hooks/use-checkout-coupons";
import { useCheckoutLookup } from "@/hooks/use-checkout-lookup";
import { useCheckoutPlacement } from "@/hooks/use-checkout-placement";
import { useCheckoutQuote } from "@/hooks/use-checkout-quote";

export function CheckoutScreen() {
  const {
    lines,
    clientReady,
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

  const clearCouponsRef = useRef(() => {});
  const onCustomerLost = useEffectEvent(() => {
    clearCouponsRef.current();
  });
  const lookup = useCheckoutLookup({
    applyCustomerCurrency,
    releaseCustomerCurrency,
    keepCustomerCurrency,
    onCustomerLost,
  });
  const coupons = useCheckoutCoupons({
    normalizedEmail: lookup.normalizedEmail,
    shopper: lookup.shopper,
    lines,
    lineProducts,
    catalogError,
  });
  useLayoutEffect(() => {
    clearCouponsRef.current = coupons.clearCoupons;
  }, [coupons.clearCoupons]);

  const quote = useCheckoutQuote({
    shopperEmail: lookup.shopper?.email,
    lines,
    applied: coupons.applied,
    lineProducts,
    shownCurrency,
    pricing,
  });
  const placement = useCheckoutPlacement({
    clientReady,
    email: lookup.email,
    lines,
    applied: coupons.applied,
    orderRequest: quote.orderRequest,
    currentQuote: quote.currentQuote,
    markSubmitAttempted: lookup.markSubmitAttempted,
    resetEmail: lookup.resetEmail,
    resetCoupons: coupons.resetCoupons,
    releaseCustomerCurrency,
    clearCart: clear,
  });

  return (
    <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
      <Suspense fallback={null}>
        <PlaceAttemptHydrator
          clientReady={clientReady}
          lines={lines}
          onRestore={(attempt) => {
            lookup.setEmail(attempt.email);
            coupons.restoreApplied(attempt.couponCodes);
            placement.restoreAttempt(attempt);
          }}
        />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <CheckoutCustomerCard
          email={lookup.email}
          emailMessage={lookup.emailMessage}
          lookingUp={lookup.lookingUp}
          shopper={lookup.shopper}
          onEmailChange={lookup.setEmail}
          onEmailBlur={() => lookup.setEmailTouched(true)}
        />
        <CheckoutCouponCard
          shopper={lookup.shopper}
          couponDraft={coupons.couponDraft}
          couponMessage={coupons.couponMessage}
          applied={coupons.applied}
          onDraftChange={(value) => {
            coupons.setCouponDraft(value);
            coupons.setCouponMessage(null);
          }}
          onApply={coupons.applyCoupon}
          onRemove={coupons.removeCoupon}
        />
      </div>
      <CheckoutSummary
        linesCount={lines.length}
        count={count}
        summaryPending={quote.summaryPending}
        summaryLines={quote.summaryLines}
        summaryCurrency={quote.summaryCurrency}
        summaryUpdating={quote.summaryUpdating}
        subtotal={quote.subtotal}
        quote={quote.quote}
        quoteMessage={quote.quoteMessage}
        catalogError={catalogError}
        pricing={pricing}
        canPlace={placement.canPlace}
        placing={placement.placing}
        placeMessage={placement.placeMessage}
        emailMessage={lookup.emailMessage}
        shopper={lookup.shopper}
        onRetryPricing={retryPricing}
        onPlaceOrder={placement.placeOrder}
      />
    </div>
  );
}
