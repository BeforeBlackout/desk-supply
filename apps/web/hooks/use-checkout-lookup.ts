"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { emailError } from "@/lib/checkout";
import { lookupCustomer, type ApiResult } from "@/lib/orders-api";
import type { ShopCustomer } from "@/lib/order-record";

export function useCheckoutLookup(input: {
  applyCustomerCurrency: (currency: "GBP" | "EUR") => void;
  releaseCustomerCurrency: () => void;
  keepCustomerCurrency: () => void;
  onCustomerLost: () => void;
}) {
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [lookup, setLookup] = useState<{
    email: string;
    result: ApiResult<ShopCustomer> | null;
  }>({ email: "", result: null });
  const matchedEmail = useRef<string | null>(null);
  const onCustomerLost = useEffectEvent(input.onCustomerLost);
  const applyCustomerCurrency = useEffectEvent(input.applyCustomerCurrency);
  const releaseCustomerCurrency = useEffectEvent(input.releaseCustomerCurrency);
  const keepCustomerCurrency = useEffectEvent(input.keepCustomerCurrency);

  const normalizedEmail = email.trim();
  const emailInvalid = emailError(email) != null;
  if (lookup.email !== normalizedEmail) {
    setLookup({ email: normalizedEmail, result: null });
  }

  useLayoutEffect(() => () => keepCustomerCurrency(), []);

  useLayoutEffect(() => {
    if (emailInvalid) {
      if (!normalizedEmail) matchedEmail.current = null;
      releaseCustomerCurrency();
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void lookupCustomer(normalizedEmail)
        .catch(() => ({
          ok: false as const,
          message: "Customer lookup is unavailable right now.",
        }))
        .then((result) => {
          if (cancelled) return;
          if (
            matchedEmail.current &&
            (!result.ok || matchedEmail.current !== result.value.email)
          ) {
            onCustomerLost();
          }
          matchedEmail.current = result.ok ? result.value.email : null;
          setLookup({ email: normalizedEmail, result });
          if (result.ok) applyCustomerCurrency(result.value.orderCurrency);
          else releaseCustomerCurrency();
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedEmail, emailInvalid]);

  const lookupResult =
    !emailInvalid && lookup.email === normalizedEmail ? lookup.result : null;
  const shopper = lookupResult?.ok ? lookupResult.value : null;
  const lookupMessage = lookupResult?.ok === false ? lookupResult.message : null;
  const lookingUp = !emailInvalid && lookupResult == null;
  const formatMessage =
    emailTouched || submitAttempted ? emailError(email) : null;
  const emailMessage = formatMessage ?? lookupMessage;

  function resetEmail() {
    setEmail("");
    setEmailTouched(false);
    setSubmitAttempted(false);
  }

  return {
    email,
    setEmail,
    setEmailTouched,
    markSubmitAttempted: () => setSubmitAttempted(true),
    normalizedEmail,
    shopper,
    lookingUp,
    emailMessage,
    resetEmail,
  };
}
