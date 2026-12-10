"use client";

import { type RefObject, useLayoutEffect } from "react";

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function tabbableIn(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) => !el.hasAttribute("disabled") && el.tabIndex >= 0,
  );
}

type UseFocusTrapOptions = {
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusSelector?: string;
  enabled?: boolean;
};

export function useFocusTrap<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    initialFocusRef,
    returnFocusSelector,
    enabled = true,
  }: UseFocusTrapOptions = {},
) {
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;
    // Narrowed copy for nested listeners — TS does not keep the null check there.
    const root: HTMLElement = container;

    function onKeyDown(event: KeyboardEvent) {
      if (root instanceof HTMLDialogElement && !root.open) return;
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
      const items = tabbableIn(root);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      const outside = !root.contains(active);
      if (event.shiftKey) {
        if (active === first || outside) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (active === last || outside) {
        event.preventDefault();
        first.focus();
      }
    }

    let previouslyInside: HTMLElement | null = initialFocusRef?.current ?? null;
    function onFocusIn(event: FocusEvent) {
      if (root instanceof HTMLDialogElement && !root.open) return;
      const target = event.target;
      if (target instanceof HTMLElement && root.contains(target)) {
        previouslyInside = target;
        return;
      }
      const items = tabbableIn(root);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const destination = previouslyInside === last ? first : last;
      destination.focus();
    }

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocusIn);
    initialFocusRef?.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocusIn);
      if (returnFocusSelector) {
        document.querySelector<HTMLElement>(returnFocusSelector)?.focus();
      }
    };
  }, [containerRef, enabled, initialFocusRef, returnFocusSelector]);
}
