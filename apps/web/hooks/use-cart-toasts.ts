"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Toast = {
  id: number;
  message: string;
};

export function useCartToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimers.current.get(id);
    if (timer) clearTimeout(timer);
    toastTimers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string) => {
      toastId.current += 1;
      const id = toastId.current;
      setToasts((current) => [{ id, message }, ...current]);
      toastTimers.current.set(
        id,
        setTimeout(() => dismissToast(id), 3500),
      );
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);

  return { toasts, showToast, dismissToast };
}
