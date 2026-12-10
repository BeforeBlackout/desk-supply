"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { refundOrder } from "@/lib/orders-api";

export function RefundSection({ orderId, totalLabel }: { orderId: string; totalLabel: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const titleId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return () => {};
    keepRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  function openDialog() {
    setError(null);
    setOpen(true);
  }

  function closeDialog() {
    if (pending) return;
    setOpen(false);
    setError(null);
  }

  function confirmRefund() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await refundOrder(orderId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <section className="flex flex-col gap-2.5 rounded-[10px] border border-[#dce3ec] bg-white p-5">
        <h2 className="text-lg font-bold leading-[25px]">Refunds</h2>
        <p className="text-[13px] leading-5 text-[#526173]">
          Request a full refund for this paid order. Partial refunds are not available.
        </p>
        <button
          type="button"
          onClick={openDialog}
          className="w-fit rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          Request full refund
        </button>
      </section>

      {open ? (
        <div className="fixed inset-0 z-20 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            aria-label="Close refund dialog"
            className="absolute inset-0 bg-[#142237]/38"
            onClick={closeDialog}
            disabled={pending}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-30 flex w-[min(470px,calc(100vw-2rem))] flex-col gap-[15px] rounded-[14px] border border-[#dce3ec] bg-white p-5 sm:p-6"
          >
            <h2 id={titleId} className="text-2xl font-bold leading-[31px]">
              Request a full refund?
            </h2>
            <p className="text-sm leading-[21px] text-[#526173]">
              This will refund the full amount paid for order #{orderId}. The refund is simulated and can’t be undone.
            </p>
            <div className="flex items-center justify-between rounded-[7px] bg-[#f4f7fb] px-3 py-2.5">
              <p className="text-sm font-semibold leading-[21px]">Refund amount</p>
              <p className="text-[21px] font-bold leading-7">{totalLabel}</p>
            </div>
            {error ? <p className="text-sm font-semibold leading-[21px] text-[#9e2134]">{error}</p> : null}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              <button
                ref={keepRef}
                type="button"
                onClick={closeDialog}
                disabled={pending}
                className="rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-[9px] text-center text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] disabled:opacity-60"
              >
                Keep order
              </button>
              <button
                type="button"
                onClick={confirmRefund}
                disabled={pending}
                className="rounded-[7px] bg-[#005db8] px-3.5 py-[9px] text-center text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] disabled:bg-[#9bb8d4]"
              >
                {pending ? "Refunding…" : "Request full refund"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
