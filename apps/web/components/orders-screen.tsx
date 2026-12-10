"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import {
  DesktopOrderRow,
  MobileOrderRow,
} from "@/components/order-row-cells";
import { useOrderDeadlines } from "@/hooks/use-order-deadlines";
import { useOrderListVersion } from "@/hooks/use-order-list-version";
import { usePagedResults } from "@/hooks/use-paged-results";
import {
  DATE_RANGE_OPTIONS,
  SEARCH_PAUSE_MS,
  isDateRange,
  presentOrderRow,
  type DateRange,
} from "@/lib/order-list-row";
import { loadOrders } from "@/lib/orders-api";
import type { ShopOrder } from "@/lib/order-record";

const rowGridClass =
  "grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-4";

const selectClass =
  "w-full cursor-pointer appearance-none rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 pr-10 text-[13px] font-semibold leading-5 text-[#192432] outline-none transition hover:border-[#b7c3d1] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20 sm:w-45";

const ORDERS_ERROR = "Orders are unavailable right now.";
const NO_ORDERS: ShopOrder[] = [];

export function OrdersScreen() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>("all");
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(query.trim().slice(0, 100)),
      SEARCH_PAUSE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const version = useOrderListVersion();
  const filterKey = JSON.stringify({ q: debouncedQuery, range: dateRange, version });
  const loadPage = useCallback(async (cursor: string | null) => {
    const body = await loadOrders({
      q: debouncedQuery,
      range: dateRange,
      cursor,
    });
    if (!body.ok) return body;
    const { orders, total, nextCursor } = body.value;
    return { ok: true as const, value: { rows: orders, total, nextCursor } };
  }, [debouncedQuery, dateRange]);
  const { page: showing, error: visibleError, loading, next } = usePagedResults(filterKey, loadPage, ORDERS_ERROR);

  const orders = useOrderDeadlines(showing?.rows ?? NO_ORDERS).map(presentOrderRow);
  const total = showing?.total ?? 0;
  const countLabel =
    showing == null
      ? ""
      : `Showing ${total} ${total === 1 ? "order" : "orders"}`;
  const hasActiveFilters = query.trim().length > 0 || dateRange !== "all";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-[10px] border border-[#dce3ec] bg-white">
        <div className="flex flex-col gap-2.5 px-4 py-3.75 sm:flex-row sm:items-center sm:justify-between sm:px-4.5">
          <label className="flex w-full items-center gap-2 rounded-[7px] border border-[#dce3ec] bg-white px-3 py-2.25 transition hover:border-[#b7c3d1] focus-within:border-[#005db8] focus-within:ring-2 focus-within:ring-[#005db8]/20 sm:w-71.25">
            <Icon name="search" alt="" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by order number"
              aria-label="Search by order number"
              className="min-w-0 flex-1 bg-transparent text-[13px] leading-5 text-[#192432] outline-none placeholder:text-[#526173]"
            />
          </label>
          <div className="relative w-full sm:w-auto">
            <select
              value={dateRange}
              onChange={(event) => {
                const value = event.target.value;
                if (!isDateRange(value)) return;
                setDateRange(value);
              }}
              aria-label="Date range"
              className={selectClass}
            >
              {DATE_RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
              <Icon name="chevron" alt="" />
            </span>
          </div>
        </div>
        <div className="h-px bg-[#dce3ec]" />

        {visibleError ? (
          <p role="alert" className="px-4 py-4 text-center text-sm leading-5.25 text-[#9e2134] sm:px-4.5">
            {visibleError}
          </p>
        ) : null}
        {loading && orders.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm leading-5.25 text-[#526173] sm:px-4.5">
            Loading orders…
          </p>
        ) : visibleError && orders.length === 0 ? null : orders.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm leading-5.25 text-[#526173] sm:px-4.5">
            {hasActiveFilters
              ? "No orders match the current filters."
              : "No orders yet."}
          </p>
        ) : (
          <>
            <div className="hidden lg:block">
              <div
                className={`${rowGridClass} bg-[#f4f7fb] px-4.5 py-2.5 text-xs font-semibold leading-4.5 text-[#526173]`}
              >
                <span>Order</span>
                <span>Items</span>
                <span>Total</span>
                <span>Order status</span>
                <span>Payment status</span>
              </div>
              {orders.map((order) => (
                <div key={order.id}>
                  <div className="h-px bg-[#dce3ec]" />
                  <DesktopOrderRow order={order} />
                </div>
              ))}
            </div>

            <div className="lg:hidden">
              {orders.map((order, index) => (
                <div key={order.id}>
                  {index > 0 ? <div className="h-px bg-[#dce3ec]" /> : null}
                  <MobileOrderRow order={order} />
                </div>
              ))}
            </div>
          </>
        )}

        <div className="h-px bg-[#dce3ec]" />
        <div className="flex flex-col gap-1 px-4 py-3.25 text-xs font-medium leading-4.5 text-[#526173] sm:flex-row sm:items-center sm:justify-between sm:px-4.5">
          <p aria-live="polite">{countLabel}</p>
          <p>Newest first</p>
        </div>
      </div>
      {visibleError || showing?.nextCursor ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={next}
            disabled={loading}
            className="inline-flex cursor-pointer items-center justify-center rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#dce3ec] disabled:hover:bg-white"
          >
            {loading ? "Loading…" : visibleError ? "Retry" : "Load more"}
          </button>
        </div>
      ) : null}
    </>
  );
}
