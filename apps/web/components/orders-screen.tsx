'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { useOrderDeadlines } from '@/hooks/use-order-deadlines';
import { useOrderListVersion } from '@/hooks/use-order-list-version';
import { usePagedResults } from '@/hooks/use-paged-results';
import { artFor, formatPrice } from '@/lib/catalog';
import { loadOrders } from '@/lib/orders-api';
import type { ShopOrder } from '@/lib/order-record';
import {
  presentOrderStatus,
  presentPaymentStatus,
  type StatusTone,
} from '@/lib/order-status';

const rowGridClass =
  'grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-4';

type OrderStatusLabel = 'Placed' | 'Confirmed' | 'Refunded';
type PaymentStatusLabel =
  'Awaiting payment' | 'Paid' | 'Failed' | 'Expired' | 'Refunded';
type DateRange = 'all' | '30d' | '6m';

const SEARCH_PAUSE_MS = 300;
const placedFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function present(order: ShopOrder): OrderRow {
  const payable = order.actions.includes('pay');
  const orderStatus = presentOrderStatus(order.status);
  const paymentStatus = presentPaymentStatus(order.paymentStatus, payable);
  return {
    id: order.id,
    createdAt: new Date(order.createdAt),
    placedLabel: placedFormatter
      .format(new Date(order.createdAt))
      .replace(',', ''),
    href: `/orders/${order.id}`,
    orderStatus,
    paymentStatus,
    total: formatPrice(order.totalPayableMinor / 100, order.currency),
    items: order.lines.map((line) => ({
      productId: line.productId,
      name: line.productName,
    })),
    payHref: payable ? `/orders/${order.id}/paying?outcome=success` : undefined,
  };
}

type OrderItemPreview = {
  productId: string;
  name: string;
};

export type OrderRow = {
  id: string;
  createdAt: Date;
  placedLabel: string;
  href: string;
  orderStatus: { label: OrderStatusLabel; tone: StatusTone };
  paymentStatus: { label: PaymentStatusLabel; tone: StatusTone };
  total: string;
  items: OrderItemPreview[];
  payHref?: string;
};

const DATE_RANGE_OPTIONS: Array<{ value: DateRange; label: string }> = [
  { value: 'all', label: 'All' },
  { value: '30d', label: 'Last 30 days' },
  { value: '6m', label: 'Last 6 months' },
];

const PREVIEW_LIMIT = 3;

function isDateRange(value: string): value is DateRange {
  return value === 'all' || value === '30d' || value === '6m';
}

const selectClass =
  'w-full cursor-pointer appearance-none rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 pr-10 text-[13px] font-semibold leading-5 text-[#192432] outline-none transition hover:border-[#b7c3d1] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20 sm:w-45';

const ORDERS_ERROR = 'Orders are unavailable right now.';
const NO_ORDERS: ShopOrder[] = [];

export function OrdersScreen() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>('all');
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

  const orders = useOrderDeadlines(showing?.rows ?? NO_ORDERS).map(present);
  const total = showing?.total ?? 0;
  const countLabel =
    showing == null
      ? ''
      : `Showing ${total} ${total === 1 ? 'order' : 'orders'}`;
  const hasActiveFilters = query.trim().length > 0 || dateRange !== 'all';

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
              ? 'No orders match the current filters.'
              : 'No orders yet.'}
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
                  <OrderRowFrame order={order} className={`${rowGridClass} px-4.5 py-3.5`}>
                    <div className="pointer-events-none relative z-10 flex min-w-0 flex-col gap-0.5 overflow-hidden">
                      <OrderId order={order} />
                      <p className="text-[13px] leading-5 text-[#526173]">
                        {order.placedLabel}
                      </p>
                    </div>
                    <div className="pointer-events-none relative z-10 min-w-0">
                      <ItemPreview items={order.items} />
                    </div>
                    <p className="pointer-events-none relative z-10 min-w-0 text-sm font-semibold leading-5.25">
                      {order.total}
                    </p>
                    <div className="pointer-events-none relative z-10 min-w-0">
                      <StatusPill
                        label={order.orderStatus.label}
                        tone={order.orderStatus.tone}
                      />
                    </div>
                    <div className="pointer-events-none relative z-10 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
                      <StatusPill
                        label={order.paymentStatus.label}
                        tone={order.paymentStatus.tone}
                      />
                      {order.payHref ? (
                        <span className="pointer-events-auto">
                          <PayNowLink href={order.payHref} />
                        </span>
                      ) : null}
                    </div>
                  </OrderRowFrame>
                </div>
              ))}
            </div>

            <div className="lg:hidden">
              {orders.map((order, index) => (
                <div key={order.id}>
                  {index > 0 ? <div className="h-px bg-[#dce3ec]" /> : null}
                  <OrderRowFrame
                    order={order}
                    className="flex flex-col gap-3 px-4 py-4 sm:px-4.5"
                  >
                    <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
                        <OrderId order={order} />
                        <p className="text-[13px] leading-5 text-[#526173]">
                          {order.placedLabel}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold leading-5.25">
                        {order.total}
                      </p>
                    </div>
                    <div className="pointer-events-none relative z-10">
                      <ItemPreview items={order.items} />
                    </div>
                    <div className="pointer-events-none relative z-10 flex flex-wrap gap-3">
                      <div className="flex flex-col items-start gap-1">
                        <p className="text-[11px] font-semibold leading-4.5 text-[#526173]">
                          Order status
                        </p>
                        <StatusPill
                          label={order.orderStatus.label}
                          tone={order.orderStatus.tone}
                        />
                      </div>
                      <div className="flex flex-col items-start gap-1">
                        <p className="text-[11px] font-semibold leading-4.5 text-[#526173]">
                          Payment status
                        </p>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                          <StatusPill
                            label={order.paymentStatus.label}
                            tone={order.paymentStatus.tone}
                          />
                          {order.payHref ? (
                            <span className="pointer-events-auto">
                              <PayNowLink href={order.payHref} />
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </OrderRowFrame>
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
            {loading ? 'Loading…' : visibleError ? 'Retry' : 'Load more'}
          </button>
        </div>
      ) : null}
    </>
  );
}

function ItemPreview({ items }: { items: OrderItemPreview[] }) {
  const shown = items.slice(0, PREVIEW_LIMIT);
  const overflow = items.length - shown.length;

  if (shown.length === 0) {
    return <p className="text-[13px] leading-5 text-[#526173]">No items</p>;
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      {shown.map((item) => {
        const art = artFor(item.productId);
        const src = art.thumb ?? art.art;
        return (
          <div
            key={`${item.productId}-${item.name}`}
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-[7px]"
            style={{ backgroundColor: art.artBackground }}
            title={item.name}
          >
            {src ? (
              <Image
                src={src}
                alt=""
                width={art.thumbWidth ?? 36}
                height={art.thumbHeight ?? 20}
                unoptimized
              />
            ) : null}
          </div>
        );
      })}
      {overflow > 0 ? (
        <span className="text-xs font-semibold leading-4.5 text-[#526173]">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}

function OrderRowFrame({
  order,
  className,
  children,
}: {
  order: OrderRow;
  className: string;
  children: ReactNode;
}) {
  return (
    <article
      aria-label={`Order ${order.id}`}
      className={`group relative cursor-pointer transition hover:bg-[#f8f9fb] has-[[data-order-link]:focus-visible]:bg-[#f8f9fb] has-[[data-order-link]:focus-visible]:outline has-[[data-order-link]:focus-visible]:outline-2 has-[[data-order-link]:focus-visible]:-outline-offset-2 has-[[data-order-link]:focus-visible]:outline-[#005db8] ${className}`}
    >
      <Link
        href={order.href}
        data-order-link
        aria-label={`Open order ${order.id}`}
        title={`#${order.id}`}
        className="absolute inset-0 z-0 outline-none"
      />
      {children}
    </article>
  );
}

function OrderId({ order }: { order: OrderRow }) {
  return (
    <span
      title={`#${order.id}`}
      className="max-w-full truncate text-sm font-semibold leading-5.25 text-[#005db8] group-hover:underline"
    >
      #{order.id}
    </span>
  );
}

function PayNowLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="inline-flex items-center gap-1.5 text-[13px] font-semibold leading-5 text-[#005db8] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
    >
      <Icon name="payment" alt="" />
      Pay now
    </Link>
  );
}
