"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { invalidateOrderListView } from "@/hooks/use-order-list-version";
import {
  placeOrder as placeOrderRequest,
  type ApiResult,
} from "@/lib/orders-api";
import type { ShopOrder } from "@/lib/order-record";
import {
  placeSignature,
  removePlaceAttempt,
  writePlaceAttempt,
  type PlaceAttempt,
  type PlaceLine,
} from "@/lib/place-attempt";

type OrderRequest = {
  email: string;
  lines: Array<{ productId: string; quantity: number }>;
  couponCodes: string[];
};

export function useCheckoutPlacement(input: {
  clientReady: boolean;
  email: string;
  lines: PlaceLine[];
  applied: string[];
  orderRequest: OrderRequest | null;
  currentQuote: ApiResult<unknown> | null;
  markSubmitAttempted: () => void;
  resetEmail: () => void;
  resetCoupons: () => void;
  releaseCustomerCurrency: () => void;
  clearCart: () => void;
}) {
  const router = useRouter();
  const [placing, setPlacing] = useState(false);
  const [placeMessage, setPlaceMessage] = useState<string | null>(null);
  const placingRef = useRef(false);

  const signature = placeSignature(input.email, input.lines, input.applied);
  const [placeAttempt, setPlaceAttempt] = useState({
    signature,
    key: null as string | null,
  });
  if (input.clientReady && placeAttempt.signature !== signature) {
    if (placeAttempt.key) removePlaceAttempt();
    setPlaceAttempt({ signature, key: null });
    setPlaceMessage(null);
  }

  const canPlace =
    input.orderRequest !== null &&
    input.currentQuote?.ok === true &&
    !placing;

  function placeOrder() {
    input.markSubmitAttempted();
    if (!canPlace || !input.orderRequest || placingRef.current) return;
    placingRef.current = true;
    setPlacing(true);
    setPlaceMessage(null);
    const key = placeAttempt.key ?? crypto.randomUUID();
    writePlaceAttempt({
      signature,
      idempotencyKey: key,
      email: input.email,
      couponCodes: input.applied,
    });
    if (!placeAttempt.key) setPlaceAttempt({ signature, key });
    void placeOrderRequest({
      ...input.orderRequest,
      idempotencyKey: key,
    })
      .catch(
        (): ApiResult<ShopOrder> => ({
          ok: false,
          message: "The order could not be placed.",
        }),
      )
      .then((result) => {
        placingRef.current = false;
        if (!result.ok) {
          setPlacing(false);
          setPlaceMessage(result.message);
          return;
        }
        invalidateOrderListView();
        flushSync(() => {
          setPlacing(false);
          removePlaceAttempt();
          input.resetEmail();
          input.resetCoupons();
          input.releaseCustomerCurrency();
          input.clearCart();
        });
        router.push(`/orders/${result.value.id}`);
      });
  }

  function restoreAttempt(attempt: PlaceAttempt) {
    setPlaceAttempt({
      signature: placeSignature(attempt.email, input.lines, attempt.couponCodes),
      key: attempt.idempotencyKey,
    });
  }

  return {
    placing,
    placeMessage,
    canPlace,
    placeOrder,
    restoreAttempt,
  };
}
