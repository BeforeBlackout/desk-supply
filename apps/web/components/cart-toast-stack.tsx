"use client";

import type { Toast } from "@/hooks/use-cart-toasts";

const TOAST_STEP = 46;

export function CartToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-4 left-1/2 z-50">
      {toasts.map((toast, index) => (
        <output
          key={toast.id}
          style={{
            transform: `translateX(-50%) translateY(${index * TOAST_STEP}px)`,
            zIndex: toasts.length - index,
          }}
          className="absolute top-0 left-1/2 block max-w-[calc(100vw-2rem)] rounded-[7px] border border-[#dce3ec] bg-white px-4 py-2.5 text-center text-[13px] font-semibold leading-5 text-[#192432] shadow-[0_8px_24px_rgba(20,34,55,0.12)] transition-transform duration-300 ease-out sm:whitespace-nowrap"
        >
          {toast.message}
        </output>
      ))}
    </div>
  );
}
