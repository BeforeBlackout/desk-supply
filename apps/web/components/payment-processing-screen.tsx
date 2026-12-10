"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { payOrder } from "@/lib/orders-api";
import { PAYMENT_PROCESSING_MS } from "@/lib/payment";

export function PaymentProcessingScreen({
  orderId,
  outcome,
  amountLabel,
}: {
  orderId: string;
  outcome: "success" | "failure";
  amountLabel: string;
}) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void payOrder(orderId, outcome).then((result) => {
        if (result.ok) {
          router.replace(`/orders/${orderId}`);
          router.refresh();
          return;
        }
        router.replace(`/orders/${orderId}?notice=${encodeURIComponent(result.message)}`);
        router.refresh();
      });
    }, PAYMENT_PROCESSING_MS);

    return () => window.clearTimeout(timer);
  }, [orderId, outcome, router]);

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-[1280px] flex-col items-center justify-center gap-8 px-4 py-16 sm:px-8 xl:px-14">
      <span
        aria-hidden
        className="size-20 animate-spin rounded-full border-[6px] border-[#dce3ec] border-t-[#005db8] sm:size-24 sm:border-8"
      />
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-4xl sm:leading-[43px]">
          Processing payment
        </h1>
        <p className="text-[15px] leading-[22px] text-[#526173]">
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
          <p className="text-sm font-medium leading-[21px] text-[#526173]">Amount due</p>
          <p className="text-[22px] font-bold leading-[29px] text-[#192432]">{amountLabel}</p>
        </div>
      </div>
    </section>
  );
}
