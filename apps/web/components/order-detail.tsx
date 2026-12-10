'use client';

import { useMemo, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { RefundSection } from '@/components/refund-section';
import { useOrderDeadlines } from '@/hooks/use-order-deadlines';
import { formatPrice } from '@/lib/catalog';
import { countryName, vatLabel, type ShopOrder } from '@/lib/order-record';
import { presentOrderDetailStatus } from '@/lib/order-status';

const placedFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function OrderDetail({
  order: snapshot,
  notice,
}: {
  order: ShopOrder;
  notice?: string;
}) {
  const [order] = useOrderDeadlines(useMemo(() => [snapshot], [snapshot]));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { payable, canRefund, paid, expired, refunded, orderBadge, paymentBadge } =
    presentOrderDetailStatus(order);
  const total = formatPrice(order.totalPayableMinor / 100, order.currency);
  const discountCodes = order.coupons.map((coupon) => coupon.code).join(', ');

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 xl:px-14 xl:py-7.25">
      <Link
        href="/orders"
        className="flex w-fit items-center gap-2 rounded-[7px] text-[13px] font-semibold leading-5 text-[#005db8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
      >
        <Icon name="back" alt="" />
        Back to orders
      </Link>

      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.75">
          <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-9 break-all sm:text-4xl sm:leading-10.75">
            Order #{order.id}
          </h1>
          <p className="text-sm leading-5.25 text-[#526173]">
            Placed{' '}
            {placedFormatter.format(new Date(order.createdAt)).replace(',', '')}{' '}
            · {countryName[order.deliveryCountry]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-5.5">
          <StatusBlock label="Order status">
            <StatusPill {...orderBadge} />
          </StatusBlock>
          <StatusBlock label="Payment status">
            <StatusPill {...paymentBadge} />
          </StatusBlock>
        </div>
      </div>

      {notice ? (
        <p className="text-sm font-semibold leading-5.25 text-[#9e2134]">
          {notice}
        </p>
      ) : null}

      <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {payable ? (
            <PaymentCard
              order={order}
              failed={order.paymentStatus === 'failed'}
              total={total}
            />
          ) : null}
          {paid && !refunded ? (
            <ConfirmedCard email={order.customerEmail} />
          ) : null}
          {canRefund ? (
            <RefundSection orderId={order.id} totalLabel={total} successFocusRef={headingRef} />
          ) : null}
          {expired ? <ExpiredCard /> : null}
          {refunded ? <RefundedCard total={total} /> : null}
          <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
            <h2 className="text-lg font-bold leading-6.25">
              Customer and delivery
            </h2>
            <AmountRow label="Customer" value={order.customerName} />
            <AmountRow label="Customer email" value={order.customerEmail} />
            <AmountRow
              label="Delivery country"
              value={countryName[order.deliveryCountry]}
            />
          </section>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-3.25 rounded-[10px] border border-[#dce3ec] bg-white p-5 lg:w-105">
          <h2 className="text-[21px] font-bold leading-7">Order summary</h2>
          {order.lines.map((line) => (
            <div
              key={line.position}
              className="flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-5.25">
                  {line.productName}
                </p>
                <p className="text-xs leading-4.5 text-[#526173]">
                  Qty {line.quantity}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold leading-5.25">
                {formatPrice(
                  (line.unitNetMinor * line.quantity) / 100,
                  order.currency,
                )}
              </p>
            </div>
          ))}
          <div className="h-px bg-[#dce3ec]" />
          <AmountRow
            label="Subtotal"
            value={formatPrice(
              order.lines.reduce(
                (sum, line) => sum + line.unitNetMinor * line.quantity,
                0,
              ) / 100,
              order.currency,
            )}
          />
          <AmountRow
            label={discountCodes ? `Discount · ${discountCodes}` : 'Discount'}
            value={
              order.discountTotalMinor === 0
                ? formatPrice(0, order.currency)
                : `−${formatPrice(order.discountTotalMinor / 100, order.currency)}`
            }
          />
          <AmountRow
            label={vatLabel(order.deliveryCountry, order.vatRatePercent)}
            value={formatPrice(order.vatTotalMinor / 100, order.currency)}
          />
          <div className="h-px bg-[#dce3ec]" />
          <div className="flex items-center justify-between">
            <p className="text-base font-semibold leading-5.75">
              {paid ? 'Total paid' : 'Order total'}
            </p>
            <p className="text-[25px] font-bold leading-8">{total}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}

function StatusBlock({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <p className="text-[11px] font-semibold leading-4.5 text-[#526173]">
        {label}
      </p>
      {children}
    </div>
  );
}

function PaymentCard({
  order,
  failed,
  total,
}: {
  order: ShopOrder;
  failed: boolean;
  total: string;
}) {
  return (
    <section className="flex flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-2xl font-bold leading-7.75">Payment</h2>
      {failed ? (
        <Notice
          icon="alert"
          tone="error"
          title="Payment unsuccessful"
          body="No payment was recorded. You can retry before the original deadline."
        />
      ) : null}
      <div className="flex items-center justify-between rounded-[7px] bg-[#f4f7fb] px-3 py-2.5">
        <p className="text-sm font-medium leading-5.25">Amount due</p>
        <p className="text-[22px] font-bold leading-7.25">{total}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href={`/orders/${order.id}/paying?outcome=success`}
          prefetch={false}
          className="rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-center text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          Pay successfully
        </Link>
        <Link
          href={`/orders/${order.id}/paying?outcome=failure`}
          prefetch={false}
          className="rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-center text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb]"
        >
          Simulate failure
        </Link>
      </div>
      <p className="text-xs leading-4.5 text-[#526173]">
        Unpaid orders expire 10 minutes after creation, even if you close this
        page.
      </p>
    </section>
  );
}

function ConfirmedCard({ email }: { email: string }) {
  return (
    <section className="flex flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-2xl font-bold leading-7.75">Order confirmed</h2>
      <Notice
        icon="check"
        tone="success"
        title="Payment successful"
        body="Your order is confirmed. This was a simulated payment."
      />
      <div className="flex items-center gap-2.25">
        <Icon name="email" alt="" />
        <p className="text-[13px] leading-5 text-[#526173]">
          Confirmation for {email} is waiting on the email sender.
        </p>
      </div>
    </section>
  );
}

function ExpiredCard() {
  return (
    <section className="flex flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-2xl font-bold leading-7.75">Payment expired</h2>
      <Notice
        icon="clock-closed"
        tone="error"
        title="The payment window has closed"
        body="This order was unpaid after 10 minutes. It can no longer be paid."
      />
      <Link
        href="/"
        className="w-fit rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-white"
      >
        Back to shop
      </Link>
    </section>
  );
}

function RefundedCard({ total }: { total: string }) {
  return (
    <section className="flex flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-2xl font-bold leading-7.75">Refund completed</h2>
      <Notice
        icon="refund"
        tone="success"
        title="Full refund completed"
        body="This order was refunded in the simulation."
      />
      <AmountRow label="Original payment" value={total} />
    </section>
  );
}

function AmountRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-[13px] leading-5">
      <p className="text-[#526173]">{label}</p>
      <p className="text-right font-semibold break-all">{value}</p>
    </div>
  );
}

function Notice({
  icon,
  tone,
  title,
  body,
}: {
  icon: IconName;
  tone: 'error' | 'success';
  title: string;
  body: string;
}) {
  const colors =
    tone === 'error'
      ? 'border-[#b73a4a] bg-[#fdeef0] text-[#9e2134]'
      : 'border-[#236141] bg-[#e8f6ee] text-[#236141]';
  return (
    <div
      className={`flex items-center gap-2.5 rounded-[7px] border px-3 py-2.5 ${colors}`}
    >
      <Icon name={icon} alt="" />
      <div>
        <p className="text-[13px] font-semibold leading-5">{title}</p>
        <p className="text-[13px] leading-5">{body}</p>
      </div>
    </div>
  );
}
