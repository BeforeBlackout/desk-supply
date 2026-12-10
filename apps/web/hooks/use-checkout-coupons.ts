"use client";

import { useState } from "react";
import type { CartLine } from "@/components/cart-provider";
import {
  pruneAppliedCoupons,
  validateCouponApply,
} from "@/lib/checkout";
import { droppedCouponMessage } from "@/lib/coupon-fit";
import type { CatalogRecord } from "@/lib/catalog-record";
import type { ShopCustomer } from "@/lib/order-record";

export function useCheckoutCoupons(input: {
  normalizedEmail: string;
  shopper: ShopCustomer | null;
  lines: CartLine[];
  lineProducts: CatalogRecord[];
  catalogError: string | null;
}) {
  const [couponDraft, setCouponDraft] = useState("");
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [applied, setApplied] = useState<string[]>([]);

  if (!input.normalizedEmail && (applied.length > 0 || couponMessage != null)) {
    setApplied([]);
    setCouponMessage(null);
  }

  const productsReady = input.lines.every((line) =>
    input.lineProducts.some((product) => product.id === line.productId),
  );
  if (
    input.shopper &&
    applied.length > 0 &&
    (input.lines.length === 0 || productsReady)
  ) {
    const { kept, dropped } = pruneAppliedCoupons(
      applied,
      input.shopper,
      input.lines,
      input.lineProducts,
    );
    if (dropped.length > 0) {
      setApplied(kept);
      setCouponMessage(droppedCouponMessage(dropped));
    }
  }

  function clearCoupons() {
    setApplied([]);
    setCouponMessage(null);
  }

  function restoreApplied(codes: string[]) {
    setApplied(codes);
    setCouponMessage(null);
  }

  function resetCoupons() {
    setCouponDraft("");
    setCouponMessage(null);
    setApplied([]);
  }

  function applyCoupon() {
    const result = validateCouponApply({
      draft: couponDraft,
      shopper: input.shopper,
      applied,
      lines: input.lines,
      products: input.lineProducts,
      catalogError: input.catalogError,
    });
    if (!result.ok) {
      setCouponMessage(result.message);
      return;
    }
    setApplied((current) => [...current, result.code]);
    setCouponDraft("");
    setCouponMessage(null);
  }

  function removeCoupon(code: string) {
    setApplied((current) => current.filter((item) => item !== code));
  }

  return {
    couponDraft,
    setCouponDraft,
    couponMessage,
    setCouponMessage,
    applied,
    applyCoupon,
    removeCoupon,
    clearCoupons,
    restoreApplied,
    resetCoupons,
  };
}
