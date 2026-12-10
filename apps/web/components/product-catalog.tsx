"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useCart } from "@/components/cart-provider";
import { Icon } from "@/components/icon";
import { artFor, formatPrice, type CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import { loadCatalog } from "@/lib/load-catalog";

const SEARCH_PAUSE_MS = 300;

type CatalogView = {
  key: string;
  currency: CurrencyCode;
  products: CatalogRecord[];
  total: number;
  nextCursor: string | null;
};

export function ProductCatalog() {
  const { addItem, catalogError, currency } = useCart();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [priceOrder, setPriceOrder] = useState<"asc" | "desc">("asc");
  const [request, setRequest] = useState<{ key: string; cursor: string | null } | null>(null);
  const [result, setResult] = useState<CatalogView | null>(null);
  const [pageError, setPageError] = useState<{ key: string; message: string } | null>(null);
  const [appending, setAppending] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim().slice(0, 100)), SEARCH_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filterKey = JSON.stringify({ currency, q: debouncedQuery, order: priceOrder });
  const activeCursor = request?.key === filterKey ? request.cursor : null;
  const showing = result?.key === filterKey ? result : null;
  const visibleError = pageError?.key === filterKey ? pageError.message : null;
  if (appending && request?.key !== filterKey) setAppending(false);
  const loading = (showing == null && visibleError == null) || (appending && request?.key === filterKey);

  useEffect(() => {
    let cancelled = false;
    const appendingNow = activeCursor != null;
    void loadCatalog(currency, {
      q: debouncedQuery,
      order: priceOrder,
      cursor: activeCursor,
    }).then((body) => {
      if (cancelled) return;
      setAppending(false);
      if (!body.ok || body.currency !== currency) {
        setPageError({ key: filterKey, message: "Prices are unavailable right now." });
        return;
      }
      setPageError(null);
      setResult((current) => {
        const kept = appendingNow && current?.key === filterKey ? current.products : [];
        return {
          key: filterKey,
          currency: body.currency,
          products: [...kept, ...body.products],
          total: body.total,
          nextCursor: body.nextCursor,
        };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [currency, debouncedQuery, priceOrder, activeCursor, filterKey]);

  const itemLabel =
    showing == null ? "" : `${showing.total} ${showing.total === 1 ? "item" : "items"}`;
  const sortAriaLabel =
    priceOrder === "asc"
      ? "Sort by price, low to high. Click to reverse."
      : "Sort by price, high to low. Click to reverse.";
  const priceCurrency = showing?.currency ?? currency;

  function loadMore() {
    if (!showing?.nextCursor || loading) return;
    setAppending(true);
    setRequest({ key: filterKey, cursor: showing.nextCursor });
  }

  return (
    <section className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7 xl:px-14">
      <div className="flex flex-col gap-2 rounded-xl bg-[#eaf4ff] px-5 py-5 sm:px-[30px] sm:py-[25px]">
        <p className="text-[11px] font-bold leading-[18px] text-[#005db8]">
          DESK SUPPLY&nbsp;&nbsp;/&nbsp;&nbsp;THE SHOP
        </p>
        <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-[32px] sm:leading-10 xl:text-[37px] xl:leading-[44px]">
          Everyday desk essentials
        </h1>
        <p className="text-sm leading-[21px] text-[#526173]">
          Find what you need for a more comfortable, productive workspace.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl font-bold leading-7 text-[#192432] sm:text-[22px] sm:leading-[29px]">
            All products
          </h2>
          <p aria-live="polite" className="text-xs font-medium leading-[18px] text-[#526173]">
            {itemLabel}
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label className="flex w-full items-center gap-2 rounded-[7px] border border-[#dce3ec] bg-white px-3 py-[9px] transition hover:border-[#b7c3d1] focus-within:border-[#005db8] focus-within:ring-2 focus-within:ring-[#005db8]/20 sm:w-[250px]">
            <Icon name="search" alt="" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="min-w-0 flex-1 bg-transparent text-[13px] leading-5 text-[#192432] outline-none placeholder:text-[#526173]"
            />
          </label>
          <button
            type="button"
            onClick={() => setPriceOrder((order) => (order === "asc" ? "desc" : "asc"))}
            aria-label={sortAriaLabel}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 whitespace-nowrap text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] sm:w-auto"
          >
            Price
            <span className={priceOrder === "asc" ? "inline-flex rotate-180" : "inline-flex"}>
              <Icon name="chevron" alt="" />
            </span>
          </button>
        </div>
      </div>

      {visibleError ? <p className="text-sm font-semibold leading-[21px] text-[#9e2134]">{visibleError}</p> : null}
      {catalogError ? <p className="text-sm font-semibold leading-[21px] text-[#9e2134]">{catalogError}</p> : null}
      <p className="sr-only" aria-live="polite">
        {loading ? "Loading products." : ""}
      </p>
      {!showing && loading ? (
        <p className="text-sm leading-[21px] text-[#526173]">Loading products.</p>
      ) : showing && showing.products.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#dce3ec] bg-white px-6 py-10 text-center text-sm leading-[21px] text-[#526173]">
          {debouncedQuery ? `No products match “${debouncedQuery}”.` : "No products are available."}
        </p>
      ) : showing ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy={loading}>
          {showing.products.map((product, index) => {
            const art = artFor(product.id);
            return (
              <article
                key={product.id}
                className="group flex min-w-0 flex-col overflow-hidden rounded-[11px] border border-[#dce3ec] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#c5d0dc] hover:shadow-[0_8px_24px_rgba(20,34,55,0.08)]"
              >
                <div className="flex h-[139px] items-center justify-center" style={{ backgroundColor: art.artBackground }}>
                  {art.art ? (
                    <Image
                      src={art.art}
                      alt=""
                      width={art.artWidth ?? 220}
                      height={art.artHeight ?? 120}
                      unoptimized
                      loading={index === 0 ? "eager" : "lazy"}
                      className="transition duration-200 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="flex flex-col gap-[5px] px-[15px] py-3">
                  <p className="text-[11px] font-medium leading-[18px] text-[#526173]">{product.category}</p>
                  <h3 className="text-base font-semibold leading-[23px] text-[#192432]">{product.name}</h3>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold leading-[23px] text-[#192432]">
                        {formatPrice(product.unitNetMinor / 100, priceCurrency)}
                      </p>
                      {!product.convertedFrom ? null : (
                        <p className="text-[11px] leading-[18px] text-[#526173]">Converted from {product.convertedFrom}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(product.id, product.name)}
                      className="cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#005db8] hover:bg-[#eaf4ff] hover:text-[#005db8] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                    >
                      ＋ Add
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {showing?.nextCursor ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="inline-flex cursor-pointer items-center justify-center rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#dce3ec] disabled:hover:bg-white"
          >
            {loading ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}

      <p className="text-xs leading-[18px] text-[#526173]">
        {loading && !showing
          ? `Updating prices to ${currency}.`
          : `Prices shown in ${priceCurrency} before VAT. VAT is calculated at checkout.`}
      </p>
    </section>
  );
}

