"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { invalidateOrderListView } from "@/hooks/use-order-list-version";
import { payOrder } from "@/lib/orders-api";
import { PAYMENT_PROCESSING_MS } from "@/lib/payment";

export function PaymentProcessingScreen({
  orderId,
  outcome,
  expiresAt,
  amountLabel,
}: {
  orderId: string;
  outcome: "success" | "failure";
  expiresAt: string;
  amountLabel: string;
}) {
  const router = useRouter();
  const submitted = useRef(false);

  useEffect(() => {
    const deadline = Date.parse(expiresAt);
    function returnToOrder(message?: string) {
      invalidateOrderListView();
      const notice = message ? `?notice=${encodeURIComponent(message)}` : "";
      router.replace(`/orders/${orderId}${notice}`);
      router.refresh();
    }

    const timer = window.setTimeout(() => {
      if (submitted.current) return;
      submitted.current = true;
      if (Date.now() >= deadline) {
        returnToOrder("The payment window has closed.");
        return;
      }
      void payOrder(orderId, outcome)
        .then((result) => returnToOrder(result.ok ? undefined : result.message))
        .catch(() => returnToOrder("The payment result could not be confirmed."));
    }, Math.max(0, Math.min(PAYMENT_PROCESSING_MS, deadline - Date.now())));

    return () => window.clearTimeout(timer);
  }, [orderId, outcome, expiresAt, router]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col items-center justify-center gap-8 px-4 py-16 sm:px-8 xl:px-14">
      <span
        aria-hidden
        className="size-20 animate-spin rounded-full border-[6px] border-[#dce3ec] border-t-[#005db8] sm:size-24 sm:border-8"
      />
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-4xl sm:leading-10.75">
          Processing payment
        </h1>
        <p className="text-[15px] leading-5.5 text-[#526173]">
          Please wait while we complete your payment.
        </p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
        <div className="flex items-center justify-between text-[13px] leading-5">
          <p className="text-[#526173]">Order</p>
          <p className="font-semibold break-all text-[#192432]">#{orderId}</p>
        </div>
        <div className="h-px bg-[#dce3ec]" />
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium leading-5.25 text-[#526173]">Amount due</p>
          <p className="text-[22px] font-bold leading-7.25 text-[#192432]">{amountLabel}</p>
        </div>
      </div>
    </main>
  );
}
