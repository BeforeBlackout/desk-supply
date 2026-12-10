'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useCart } from '@/components/cart-provider';
import { Icon } from '@/components/icon';
import { usePagedResults } from '@/hooks/use-paged-results';
import { artFor, formatPrice } from '@/lib/catalog';
import { loadCatalog } from '@/lib/load-catalog';

const SEARCH_PAUSE_MS = 300;

const PRICE_ERROR = 'Prices are unavailable right now.';

export function ProductCatalog() {
  const { addItem, currency } = useCart();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [priceOrder, setPriceOrder] = useState<'asc' | 'desc'>('asc');
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(query.trim().slice(0, 100)),
      SEARCH_PAUSE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const filterKey = JSON.stringify({
    currency,
    q: debouncedQuery,
    order: priceOrder,
  });
  const loadPage = useCallback(async (cursor: string | null) => {
    const body = await loadCatalog(currency, {
      q: debouncedQuery,
      order: priceOrder,
      cursor,
    });
    if (!body.ok || body.currency !== currency) return { ok: false as const, message: PRICE_ERROR };
    return { ok: true as const, value: { rows: body.products, total: body.total, nextCursor: body.nextCursor } };
  }, [currency, debouncedQuery, priceOrder]);
  const { page: showing, error: visibleError, loading, next } = usePagedResults(filterKey, loadPage, PRICE_ERROR);

  const itemLabel =
    showing == null
      ? ''
      : `${showing.total} ${showing.total === 1 ? 'item' : 'items'}`;
  const sortAriaLabel =
    priceOrder === 'asc'
      ? 'Sort by price, low to high. Click to reverse.'
      : 'Sort by price, high to low. Click to reverse.';
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl font-bold leading-7 text-[#192432] sm:text-[22px] sm:leading-7.25">
            All products
          </h2>
          <p
            aria-live="polite"
            className="text-xs font-medium leading-4.5 text-[#526173]"
          >
            {itemLabel}
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label className="flex w-full items-center gap-2 rounded-[7px] border border-[#dce3ec] bg-white px-3 py-2.25 transition hover:border-[#b7c3d1] focus-within:border-[#005db8] focus-within:ring-2 focus-within:ring-[#005db8]/20 sm:w-62.5">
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
            onClick={() =>
              setPriceOrder((order) => (order === 'asc' ? 'desc' : 'asc'))
            }
            aria-label={sortAriaLabel}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 whitespace-nowrap text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] sm:w-auto"
          >
            Price
            <span
              className={
                priceOrder === 'asc' ? 'inline-flex rotate-180' : 'inline-flex'
              }
            >
              <Icon name="chevron" alt="" />
            </span>
          </button>
        </div>
      </div>

      {visibleError ? (
        <p role="alert" className="text-sm font-semibold leading-5.25 text-[#9e2134]">
          {visibleError}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {loading ? 'Loading products.' : ''}
      </p>
      {!showing && loading ? (
        <p className="text-sm leading-5.25 text-[#526173]">
          Loading products.
        </p>
      ) : showing && showing.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#dce3ec] bg-white px-6 py-10 text-center text-sm leading-5.25 text-[#526173]">
          {debouncedQuery
            ? `No products match “${debouncedQuery}”.`
            : 'No products are available.'}
        </p>
      ) : showing ? (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy={loading}
        >
          {showing.rows.map((product, index) => {
            const art = artFor(product.id);
            return (
              <article
                key={product.id}
                className="group flex min-w-0 flex-col overflow-hidden rounded-[11px] border border-[#dce3ec] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#c5d0dc] hover:shadow-[0_8px_24px_rgba(20,34,55,0.08)]"
              >
                <div
                  className="flex h-34.75 items-center justify-center"
                  style={{ backgroundColor: art.artBackground }}
                >
                  {art.art ? (
                    <Image
                      src={art.art}
                      alt=""
                      width={art.artWidth ?? 220}
                      height={art.artHeight ?? 120}
                      unoptimized
                      loading={index === 0 ? 'eager' : 'lazy'}
                      className="transition duration-200 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.25 px-3.75 py-3">
                  <p className="text-[11px] font-medium leading-4.5 text-[#526173]">
                    {product.category}
                  </p>
                  <h3 className="text-base font-semibold leading-5.75 text-[#192432]">
                    {product.name}
                  </h3>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold leading-5.75 text-[#192432]">
                        {formatPrice(product.unitNetMinor / 100, currency)}
                      </p>
                      {!product.convertedFrom ? null : (
                        <p className="text-[11px] leading-4.5 text-[#526173]">
                          Converted from {product.convertedFrom}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(product.id, product.name)}
                      className="cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#005db8] hover:bg-[#eaf4ff] hover:text-[#005db8] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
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

      {visibleError || showing?.nextCursor ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={next}
            disabled={loading}
            className="inline-flex cursor-pointer items-center justify-center rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#dce3ec] disabled:hover:bg-white"
          >
            {loading ? 'Loading…' : visibleError ? 'Retry' : 'Load more'}
          </button>
        </div>
      ) : null}

      <p className="text-xs leading-4.5 text-[#526173]">
        {loading && !showing
          ? `Updating prices to ${currency}.`
          : `Prices shown in ${currency} before VAT. VAT is calculated at checkout.`}
      </p>
    </>
  );
}
