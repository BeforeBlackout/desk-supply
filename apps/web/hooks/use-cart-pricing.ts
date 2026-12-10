"use client";

import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import type { StoredCartLine } from "@/lib/cart-storage";
import { loadCatalog } from "@/lib/load-catalog";

type PricedLines = {
  key: string;
  attempt: number;
  products: CatalogRecord[];
  error: string | null;
  shownCurrency: CurrencyCode;
};

const NO_PRODUCTS: CatalogRecord[] = [];

export function useCartPricing(
  lines: StoredCartLine[],
  currency: CurrencyCode,
  clientReady: boolean,
  updateLines: (update: (current: StoredCartLine[]) => StoredCartLine[]) => void,
) {
  const [priceState, setPriceState] = useState<PricedLines | null>(null);
  const [attempt, setAttempt] = useState(0);
  const lineIdKey = useMemo(
    () => [...new Set(lines.map((line) => line.productId))].sort().join(","),
    [lines],
  );
  const requestKey = clientReady ? `${currency}:${lineIdKey}` : null;
  const emptyCart = clientReady && lineIdKey.length === 0;
  const pricesMatch = priceState?.key === requestKey && priceState.attempt === attempt;
  const pricing = requestKey != null && !emptyCart && !pricesMatch;
  const lineProducts = emptyCart || priceState == null || priceState.error ? NO_PRODUCTS : priceState.products;
  const catalogError = pricesMatch ? priceState.error : null;
  const shownCurrency = lineProducts === NO_PRODUCTS ? currency : (priceState?.shownCurrency ?? currency);

  useLayoutEffect(() => {
    if (!clientReady || lineIdKey.length === 0) return () => {};
    let cancelled = false;
    const requestedIds = lineIdKey.split(",");
    const key = `${currency}:${lineIdKey}`;

    function showPriceError() {
      if (cancelled) return;
      setPriceState({
        key,
        attempt,
        products: NO_PRODUCTS,
        error: "Prices are unavailable right now.",
        shownCurrency: currency,
      });
    }

    void loadCatalog(currency, { ids: requestedIds })
      .then((priced) => {
        if (cancelled) return;
        if (!priced.ok || priced.currency !== currency) {
          showPriceError();
          return;
        }
        setPriceState({
          key,
          attempt,
          products: priced.products,
          error: null,
          shownCurrency: currency,
        });
        const requested = new Set(requestedIds);
        const returned = new Set(priced.products.map((product) => product.id));
        updateLines((current) => {
          const next = current.filter(
            (line) => !requested.has(line.productId) || returned.has(line.productId),
          );
          return next.length === current.length ? current : next;
        });
      })
      .catch(showPriceError);

    return () => {
      cancelled = true;
    };
  }, [clientReady, currency, lineIdKey, updateLines, attempt]);

  const retryPricing = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return { lineProducts, catalogError, pricing, shownCurrency, retryPricing };
}
