"use client";

import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { invalidateOrderListView } from "@/hooks/use-order-list-version";
import { refundOrder } from "@/lib/orders-api";

export function RefundSection({ orderId, totalLabel, successFocusRef }: {
  orderId: string;
  totalLabel: string;
  successFocusRef: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const titleId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);
  useFocusTrap(dialogRef, { enabled: open, initialFocusRef: keepRef });

  function openDialog() {
    setError(null);
    setOpen(true);
  }

  function closeDialog() {
    if (inFlight.current) return;
    dialogRef.current?.close();
    setOpen(false);
    setError(null);
    triggerRef.current?.focus();
  }

  function confirmRefund() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    void refundOrder(orderId).then((result) => {
      if (!result.ok) {
        setError(result.message);
        return;
      }
      invalidateOrderListView();
      dialogRef.current?.close();
      setOpen(false);
      successFocusRef.current?.focus();
      router.refresh();
    }).catch(() => {
      setError("The refund result could not be confirmed.");
    }).finally(() => {
      inFlight.current = false;
      setPending(false);
    });
  }

  return (
    <>
      <section className="flex flex-col gap-2.5 rounded-[10px] border border-[#dce3ec] bg-white p-5">
        <h2 className="text-lg font-bold leading-6.25">Refunds</h2>
        <p className="text-[13px] leading-5 text-[#526173]">
          Request a full refund for this paid order. Partial refunds are not available.
        </p>
        <button
          ref={triggerRef}
          type="button"
          onClick={openDialog}
          className="w-fit rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          Request full refund
        </button>
      </section>

      {open ? (
        <dialog
          ref={dialogRef}
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 m-0 hidden h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-4 open:flex sm:items-center"
          onCancel={(event) => {
            event.preventDefault();
            closeDialog();
          }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="absolute inset-0 bg-[#142237]/38"
            onClick={closeDialog}
            disabled={pending}
          />
          <div
            className="relative flex max-h-full w-[min(470px,calc(100vw-2rem))] flex-col gap-3.75 overflow-y-auto rounded-[14px] border border-[#dce3ec] bg-white p-5 text-[#192432] sm:p-6"
          >
            <h2 id={titleId} className="text-2xl font-bold leading-7.75">
              Request a full refund?
            </h2>
            <p className="text-sm leading-5.25 text-[#526173]">
              This will refund the full amount paid for order #{orderId}. The refund is simulated and can’t be undone.
            </p>
            <div className="flex items-center justify-between rounded-[7px] bg-[#f4f7fb] px-3 py-2.5">
              <p className="text-sm font-semibold leading-5.25">Refund amount</p>
              <p className="text-[21px] font-bold leading-7">{totalLabel}</p>
            </div>
            {error ? <p role="alert" className="text-sm font-semibold leading-5.25 text-[#9e2134]">{error}</p> : null}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              <button
                ref={keepRef}
                type="button"
                onClick={closeDialog}
                aria-disabled={pending}
                className="rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-center text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] aria-disabled:opacity-60"
              >
                Keep order
              </button>
              <button
                type="button"
                onClick={confirmRefund}
                aria-disabled={pending}
                className="rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-center text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] aria-disabled:bg-[#9bb8d4]"
              >
                {pending ? "Refunding…" : "Request full refund"}
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
