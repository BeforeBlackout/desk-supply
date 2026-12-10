"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { artFor } from "@/lib/catalog";

const rowGridClass =
  "grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-4";

type Tone = "muted" | "amber" | "green" | "red" | "blue";

type OrderStatusLabel = "Placed" | "Confirmed" | "Refunded";
type PaymentStatusLabel = "Awaiting payment" | "Paid" | "Failed" | "Expired" | "Refunded";
type DateRange = "all" | "30d" | "6m";

type OrderItemPreview = {
  productId: string;
  name: string;
};

export type OrderRow = {
  id: string;
  createdAt: Date;
  placedLabel: string;
  href: string;
  orderStatus: { label: OrderStatusLabel; tone: Tone };
  paymentStatus: { label: PaymentStatusLabel; tone: Tone };
  total: string;
  items: OrderItemPreview[];
  payHref?: string;
};

const toneStyles: Record<Tone, { bg: string; text: string; dot: IconName }> = {
  muted: { bg: "bg-[#f4f7fb]", text: "text-[#526173]", dot: "dot-muted" },
  amber: { bg: "bg-[#fff3d9]", text: "text-[#755000]", dot: "dot-amber" },
  green: { bg: "bg-[#e8f6ee]", text: "text-[#236141]", dot: "dot-green" },
  red: { bg: "bg-[#fdeef0]", text: "text-[#9e2134]", dot: "dot-red" },
  blue: { bg: "bg-[#eaf4ff]", text: "text-[#005db8]", dot: "dot-blue" },
};

const DATE_RANGE_OPTIONS: Array<{ value: DateRange; label: string }> = [
  { value: "all", label: "All" },
  { value: "30d", label: "Last 30 days" },
  { value: "6m", label: "Last 6 months" },
];

const PREVIEW_LIMIT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function isDateRange(value: string): value is DateRange {
  return value === "all" || value === "30d" || value === "6m";
}

function rangeStart(range: DateRange, now: Date) {
  if (range === "all") return null;
  if (range === "30d") return new Date(now.getTime() - 30 * DAY_MS);
  const start = new Date(now);
  start.setMonth(start.getMonth() - 6);
  return start;
}

const selectClass =
  "w-full cursor-pointer appearance-none rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] pr-10 text-[13px] font-semibold leading-5 text-[#192432] outline-none transition hover:border-[#b7c3d1] focus:border-[#005db8] focus:ring-2 focus:ring-[#005db8]/20 sm:w-[180px]";

export function OrdersScreen({ orders, error }: { orders: OrderRow[]; error?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [windowStart, setWindowStart] = useState<Date | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^#/, "");
    const start = windowStart;
    return orders.filter((order) => {
      const idMatch = !needle || order.id.toLowerCase().includes(needle);
      const dateMatch = start == null || order.createdAt >= start;
      return idMatch && dateMatch;
    });
  }, [orders, query, windowStart]);

  const countLabel = `Showing ${visible.length} ${visible.length === 1 ? "order" : "orders"}`;
  const hasActiveFilters = query.trim().length > 0 || dateRange !== "all";

  function openOrder(href: string) {
    router.push(href);
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLElement>, href: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openOrder(href);
    }
  }

  function stopRowNav(event: { stopPropagation: () => void }) {
    event.stopPropagation();
  }

  return (
    <section className="mx-auto flex w-full min-w-0 max-w-[1280px] flex-col gap-5 px-4 py-6 sm:px-8 xl:px-14 xl:py-[29px]">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-[3px]">
          <h1 className="text-[28px] font-bold leading-9 sm:text-4xl sm:leading-[43px]">Orders</h1>
          <p className="text-[15px] leading-[22px] text-[#526173]">
            View previous orders, track payments, and manage available actions.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          Browse products
        </Link>
      </div>

      <div className="min-w-0 overflow-hidden rounded-[10px] border border-[#dce3ec] bg-white">
        <div className="flex flex-col gap-2.5 px-4 py-[15px] sm:flex-row sm:items-center sm:justify-between sm:px-[18px]">
          <label className="flex w-full items-center gap-2 rounded-[7px] border border-[#dce3ec] bg-white px-3 py-[9px] transition hover:border-[#b7c3d1] focus-within:border-[#005db8] focus-within:ring-2 focus-within:ring-[#005db8]/20 sm:w-[285px]">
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
                setWindowStart(value === "all" ? null : rangeStart(value, new Date()));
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

        {error ? (
          <p className="px-4 py-10 text-center text-sm leading-[21px] text-[#9e2134] sm:px-[18px]">{error}</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm leading-[21px] text-[#526173] sm:px-[18px]">
            {hasActiveFilters
              ? "No orders match the current filters."
              : "No orders yet."}
          </p>
        ) : (
          <>
            <div className="hidden lg:block">
              <div
                className={`${rowGridClass} bg-[#f4f7fb] px-[18px] py-2.5 text-xs font-semibold leading-[18px] text-[#526173]`}
              >
                <span>Order</span>
                <span>Items</span>
                <span>Total</span>
                <span>Order status</span>
                <span>Payment status</span>
              </div>
              {visible.map((order) => (
                <div key={order.id}>
                  <div className="h-px bg-[#dce3ec]" />
                  <div
                    role="link"
                    tabIndex={0}
                    aria-label={`Open order ${order.id}`}
                    onClick={() => openOrder(order.href)}
                    onKeyDown={(event) => onRowKeyDown(event, order.href)}
                    className={`${rowGridClass} cursor-pointer px-[18px] py-3.5 transition hover:bg-[#f8f9fb] focus-visible:bg-[#f8f9fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#005db8]`}
                  >
                    <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
                      <Link
                        href={order.href}
                        onClick={stopRowNav}
                        title={`#${order.id}`}
                        className="max-w-full truncate text-sm font-semibold leading-[21px] text-[#005db8] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                      >
                        #{order.id}
                      </Link>
                      <p className="text-[13px] leading-5 text-[#526173]">{order.placedLabel}</p>
                    </div>
                    <div className="min-w-0">
                      <ItemPreview items={order.items} />
                    </div>
                    <p className="min-w-0 text-sm font-semibold leading-[21px]">{order.total}</p>
                    <div className="min-w-0">
                      <StatusPill label={order.orderStatus.label} tone={order.orderStatus.tone} />
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
                      <StatusPill
                        label={order.paymentStatus.label}
                        tone={order.paymentStatus.tone}
                      />
                      {order.payHref ? (
                        <div onClick={stopRowNav} onKeyDown={stopRowNav}>
                          <PayNowLink href={order.payHref} />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:hidden">
              {visible.map((order, index) => (
                <div key={order.id}>
                  {index > 0 ? <div className="h-px bg-[#dce3ec]" /> : null}
                  <div
                    role="link"
                    tabIndex={0}
                    aria-label={`Open order ${order.id}`}
                    onClick={() => openOrder(order.href)}
                    onKeyDown={(event) => onRowKeyDown(event, order.href)}
                    className="flex cursor-pointer flex-col gap-3 px-4 py-4 transition hover:bg-[#f8f9fb] focus-visible:bg-[#f8f9fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#005db8] sm:px-[18px]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
                        <Link
                          href={order.href}
                          onClick={stopRowNav}
                          title={`#${order.id}`}
                          className="max-w-full truncate text-sm font-semibold leading-[21px] text-[#005db8] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                        >
                          #{order.id}
                        </Link>
                        <p className="text-[13px] leading-5 text-[#526173]">{order.placedLabel}</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold leading-[21px]">{order.total}</p>
                    </div>
                    <ItemPreview items={order.items} />
                    <div className="flex flex-wrap gap-3">
                      <div className="flex flex-col items-start gap-1">
                        <p className="text-[11px] font-semibold leading-[18px] text-[#526173]">
                          Order status
                        </p>
                        <StatusPill label={order.orderStatus.label} tone={order.orderStatus.tone} />
                      </div>
                      <div className="flex flex-col items-start gap-1">
                        <p className="text-[11px] font-semibold leading-[18px] text-[#526173]">
                          Payment status
                        </p>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                          <StatusPill
                            label={order.paymentStatus.label}
                            tone={order.paymentStatus.tone}
                          />
                          {order.payHref ? (
                            <div onClick={stopRowNav} onKeyDown={stopRowNav}>
                              <PayNowLink href={order.payHref} />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="h-px bg-[#dce3ec]" />
        <div className="flex flex-col gap-1 px-4 py-[13px] text-xs font-medium leading-[18px] text-[#526173] sm:flex-row sm:items-center sm:justify-between sm:px-[18px]">
          <p aria-live="polite">{countLabel}</p>
          <p>Newest first</p>
        </div>
      </div>
    </section>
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
        return (
          <div
            key={`${item.productId}-${item.name}`}
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-[7px]"
            style={{ backgroundColor: art.artBackground }}
            title={item.name}
          >
            {art.art || art.thumb ? (
              <Image
                src={art.thumb ?? art.art!}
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
        <span className="text-xs font-semibold leading-[18px] text-[#526173]">+{overflow}</span>
      ) : null}
    </div>
  );
}

function PayNowLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-[13px] font-semibold leading-5 text-[#005db8] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
    >
      <Icon name="payment" alt="" />
      Pay now
    </Link>
  );
}

export function StatusPill({ label, tone }: { label: string; tone: Tone }) {
  const style = toneStyles[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-[9px] py-1 ${style.bg}`}>
      <Icon name={style.dot} alt="" />
      <span className={`text-xs font-semibold leading-[18px] ${style.text}`}>{label}</span>
    </span>
  );
}
