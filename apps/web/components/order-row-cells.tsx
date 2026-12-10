"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/status-pill";
import { artFor } from "@/lib/catalog";
import {
  PREVIEW_LIMIT,
  type OrderItemPreview,
  type OrderRow,
} from "@/lib/order-list-row";
import { payingHref } from "@/lib/payment";

export function OrderRowFrame({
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

export function OrderId({ order }: { order: OrderRow }) {
  return (
    <span
      title={`#${order.id}`}
      className="max-w-full truncate text-sm font-semibold leading-5.25 text-[#005db8] group-hover:underline"
    >
      #{order.id}
    </span>
  );
}

export function OrderIdentity({ order }: { order: OrderRow }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
      <OrderId order={order} />
      <p className="text-[13px] leading-5 text-[#526173]">{order.placedLabel}</p>
    </div>
  );
}

export function ItemPreview({ items }: { items: OrderItemPreview[] }) {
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

export function PayNowLink({ orderId }: { orderId: string }) {
  const router = useRouter();
  return (
    <Link
      href={payingHref(orderId, "success")}
      prefetch={false}
      onClick={(event) => {
        event.preventDefault();
        router.push(payingHref(orderId));
      }}
      className="inline-flex items-center gap-1.5 text-[13px] font-semibold leading-5 text-[#005db8] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
    >
      <Icon name="payment" alt="" />
      Pay now
    </Link>
  );
}

export function OrderStatusPill({ order }: { order: OrderRow }) {
  return (
    <StatusPill label={order.orderStatus.label} tone={order.orderStatus.tone} />
  );
}

export function PaymentStatusCell({ order }: { order: OrderRow }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <StatusPill
        label={order.paymentStatus.label}
        tone={order.paymentStatus.tone}
      />
      {order.canPay ? (
        <span className="pointer-events-auto">
          <PayNowLink orderId={order.id} />
        </span>
      ) : null}
    </div>
  );
}

export function DesktopOrderRow({ order }: { order: OrderRow }) {
  return (
    <OrderRowFrame
      order={order}
      className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-4 px-4.5 py-3.5"
    >
      <div className="pointer-events-none relative z-10 min-w-0 overflow-hidden">
        <OrderIdentity order={order} />
      </div>
      <div className="pointer-events-none relative z-10 min-w-0">
        <ItemPreview items={order.items} />
      </div>
      <p className="pointer-events-none relative z-10 min-w-0 text-sm font-semibold leading-5.25">
        {order.total}
      </p>
      <div className="pointer-events-none relative z-10 min-w-0">
        <OrderStatusPill order={order} />
      </div>
      <div className="pointer-events-none relative z-10 flex min-w-0">
        <PaymentStatusCell order={order} />
      </div>
    </OrderRowFrame>
  );
}

export function MobileOrderRow({ order }: { order: OrderRow }) {
  return (
    <OrderRowFrame
      order={order}
      className="flex flex-col gap-3 px-4 py-4 sm:px-4.5"
    >
      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3">
        <OrderIdentity order={order} />
        <p className="shrink-0 text-sm font-semibold leading-5.25">{order.total}</p>
      </div>
      <div className="pointer-events-none relative z-10">
        <ItemPreview items={order.items} />
      </div>
      <div className="pointer-events-none relative z-10 flex flex-wrap gap-3">
        <div className="flex flex-col items-start gap-1">
          <p className="text-[11px] font-semibold leading-4.5 text-[#526173]">
            Order status
          </p>
          <OrderStatusPill order={order} />
        </div>
        <div className="flex flex-col items-start gap-1">
          <p className="text-[11px] font-semibold leading-4.5 text-[#526173]">
            Payment status
          </p>
          <PaymentStatusCell order={order} />
        </div>
      </div>
    </OrderRowFrame>
  );
}
