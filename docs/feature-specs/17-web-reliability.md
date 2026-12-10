# Unit 17: Web reliability

## Goal

Make the existing Desk Supply flows safe to use when requests are slow, fail, or return out of order. Checkout submits only after the current inputs have a reviewed quote, lists can recover from failed requests, and order actions reflect current availability.

## Design

Keep the existing routes, layout, styling, and simulated payment flow. Reuse the existing summary overlay, status pills, error copy patterns, and refund dialog styling. Work through checkout first, then pagination and read recovery, then order actions and the refund dialog.

## Implementation

### Checkout quote and customer lookup

- In `checkout-screen.tsx`, bind a successful quote to the matched email, ordered cart lines and quantities, and applied coupons in request order. The previous quote may remain visible under the loading overlay, but both the **Place order** button and its handler require a successful quote for the current inputs. A failed or superseded quote cannot enable submit.
- A late customer lookup must not update the shopper, coupons, or shared currency. Invalidate the lookup when the email changes, including when it becomes invalid or empty, and when checkout unmounts. Only the current response may lock the currency. Preserve the existing behavior for a completed match, a failed lookup, and leaving checkout.
- Verify Unit 16's client idempotency contract end to end within one checkout visit: retrying the unchanged submission after an ambiguous response reuses the key; editing the email, lines, or coupons invalidates it. A successful response clears the cart and opens the returned order.

### Catalog and order pagination

- In `product-catalog.tsx` and `orders-screen.tsx`, reset the cursor and loaded rows when the effective filters change. Switching from A to B and back to A after appending must fetch A's first page. Keep the existing debounce, page size, and cursor contracts.
- A failed first page gets a retry control. A failed append keeps the already loaded rows and retries the same cursor on demand. A late response cannot replace or append to a different filter's results.

### Failed reads and actionable order state

- Preserve the distinction between an upstream order `404` and a temporary failure in the web API adapter. The order detail and payment routes show not-found only for `404`; unavailable or invalid responses get a recoverable error. A retry of the order read must not resend a payment that was already submitted.
- In the cart drawer, a failed price lookup ends the loading state and exposes an unavailable price or subtotal with a retry. Do not present missing prices as a zero subtotal, silently drop lines because of an outage, or display prices for the wrong currency as current.
- In the orders list and detail, stop offering payment once the deadline passes, including on an already-open screen, and refresh the order data. After a payment state conflict, refresh or invalidate the affected cached reads so the page stops offering the stale action. The API still decides whether payment is allowed; the worker still persists expiry and restores stock.

### Refund modal and lint

- Make the refund confirmation keyboard-modal: focus starts on **Keep order**, Tab and Shift+Tab stay inside, and background controls cannot be used. Cancel and Escape return focus to the trigger; after a successful refund, move focus to a stable part of the refreshed detail if the trigger is gone. Keep a failed refund in the open dialog with its error and preserve the in-flight submission guard.
- Resolve the 13 web lint errors reported in the review: 11 in `tests/orders-api.test.ts` and one each in `hooks/use-focus-trap.ts` and `components/orders-screen.tsx`. Keep the lint rules in force.

## Dependencies

- Units 9 and 10 for the checkout and order flows, 11–13 for the existing test and lint setup, and 16 for idempotent place and order pagination. No new package is planned.

## Out of scope

- API-side price locking, quote tokens, or a new create-order contract. The API still reprices on create; the web guard only prevents submission against a quote for different inputs.
- Persisting checkout identity, coupons, or an unfinished order attempt through a reload.
- Auth, real payment providers, changes to worker expiry, cross-process cache invalidation, and a visual restyle.

## Decisions

- Use the existing API contracts. Keep pricing and state transitions on the server and make the UI distinguish loading, success, and retryable failure.
- Use focused web component tests for request races and error states, and the existing Playwright suite for a lost-response checkout retry and keyboard refund behavior. Do not depend on a live worker tick or a ten-minute delay to test payment availability.
- When implementing, update `docs/ui-context.md` and `TESTING.md` for the changed interactions and coverage. Keep the order-cache description in `docs/architecture.md` and `LIMITATIONS.md` accurate if cache or freshness behavior changes.

## Open questions

- None for this unit. Server-enforced reviewed totals and recovery across a reload are separate product decisions.

## Verify when done

- [x] Changing a line or coupon while a quote is pending disables placement; a successful quote for the current inputs re-enables it. A failed quote never enables it.
- [x] A delayed lookup cannot change the shopper, coupons, or currency after a newer email, a cleared email, or departure from checkout.
- [x] Simulate a lost first create response after a commit. Retrying the same checkout sends the same key, opens the original order, and does not reserve stock twice. Editing the request before place uses a new key.
- [x] On both lists, load more and switch A → B → A. A restarts on page one. A failed append preserves loaded rows and retry appends the next page once.
- [x] A true missing order shows 404. A temporary order or cart pricing failure shows an accurate, retryable state and recovers after service returns.
- [x] An already-open unpaid order stops offering payment at the deadline; a server state conflict clears the stale action without recording a second payment.
- [x] Refund confirm traps keyboard focus, restores it on dismissal, and shows a failed refund without closing.
- [x] Web unit tests, affected Playwright flows, `pnpm build`, and `pnpm lint` pass. Check affected screens at mobile and desktop widths with no unexpected console errors.
