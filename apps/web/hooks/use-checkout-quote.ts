"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import type { CartLine } from "@/components/cart-provider";
import {
  buildCheckoutSummaryLines,
  checkoutSummaryPending,
  formatCheckoutSubtotal,
} from "@/lib/checkout";
import type { CatalogRecord } from "@/lib/catalog-record";
import type { CurrencyCode } from "@/lib/catalog";
import { quoteOrder, type ApiResult } from "@/lib/orders-api";
import type { ShopQuote } from "@/lib/order-record";

export function useCheckoutQuote(input: {
  shopperEmail: string | undefined;
  lines: CartLine[];
  applied: string[];
  lineProducts: CatalogRecord[];
  shownCurrency: CurrencyCode;
  pricing: boolean;
}) {
  const [quoteState, setQuoteState] = useState<{
    key: string | null;
    result: ApiResult<ShopQuote> | null;
    previous: ShopQuote | null;
  }>({ key: null, result: null, previous: null });

  const orderRequest = useMemo(
    () =>
      input.shopperEmail && input.lines.length > 0
        ? {
            email: input.shopperEmail,
            lines: input.lines,
            couponCodes: input.applied,
          }
        : null,
    [input.shopperEmail, input.lines, input.applied],
  );
  const quoteKey = orderRequest ? JSON.stringify(orderRequest) : null;
  if (quoteState.key !== quoteKey) {
    setQuoteState({
      key: quoteKey,
      result: null,
      previous: quoteState.result?.ok
        ? quoteState.result.value
        : quoteState.previous,
    });
  }

  useLayoutEffect(() => {
    if (!orderRequest) return undefined;
    let cancelled = false;
    void quoteOrder(orderRequest)
      .catch(() => ({
        ok: false as const,
        message: "The total could not be calculated.",
      }))
      .then((result) => {
        if (!cancelled) setQuoteState({ key: quoteKey, result, previous: null });
      });
    return () => {
      cancelled = true;
    };
  }, [orderRequest, quoteKey]);

  const currentQuote = quoteState.key === quoteKey ? quoteState.result : null;
  const quoting = quoteKey != null && currentQuote == null;
  const quote =
    currentQuote?.ok
      ? currentQuote.value
      : quoting
        ? quoteState.previous
        : null;
  const quoteMessage = currentQuote?.ok === false ? currentQuote.message : null;
  const summaryUpdating = input.pricing || quoting;
  const summaryCurrency = quote?.currency ?? input.shownCurrency;
  const summaryLines = buildCheckoutSummaryLines(
    quote,
    input.lines,
    input.lineProducts,
  );
  const summaryPending = checkoutSummaryPending(quote, input.lines, summaryLines);
  const subtotal = formatCheckoutSubtotal(summaryLines, summaryCurrency);

  return {
    orderRequest,
    currentQuote,
    quote,
    quoteMessage,
    summaryUpdating,
    summaryCurrency,
    summaryLines,
    summaryPending,
    subtotal,
  };
}
