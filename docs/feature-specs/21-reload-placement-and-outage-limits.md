# Unit 21: Reload placement and outage limits

## Goal

A place that has already been submitted keeps its idempotency key across a reload in the same tab, so a lost response does not reserve stock twice. The reviewer docs state what a down worker, a failing mailer, and a future payment provider do. Expiry stays on the worker.

## Design

No new layout, color, or copy. Checkout looks the same.

A refresh that never pressed **Place order** still starts with an empty email and no coupons. Pressing **Place order** is what stores the attempt. A second browser tab does not see that attempt.

## Implementation

### Why a key alone does not survive a reload

`useCheckoutPlacement` keeps the key in React state, keyed by email, cart lines, and applied coupons. A refresh clears the email and the coupons. The cart lines come back from `localStorage`. The signature no longer matches, so a new key is created and a second order can reserve stock.

The stored attempt has to bring the email and the coupons back with the key. Otherwise the retry is a different request.

### What is stored

`sessionStorage` key `desk-supply-place`. One JSON object:

- `signature` — the same string `useCheckoutPlacement` already builds from email, lines, and applied coupons
- `idempotencyKey`
- `email`
- `couponCodes` — applied coupons in request order

Write it when **Place order** is clicked, before the request, at the moment the key is chosen. A retry in the same visit keeps using that record.

Remove it in the successful-place update, together with the email, coupons, currency release, and cart clear. Remove it when the email, the lines, or the coupons differ from `signature`.

Do not compare lines, and do not delete the record, until the cart has hydrated (`clientReady`). The first render still has an empty cart.

### Restore

Follow `CartStorageHydrator`: `use(browser())`, then `useLayoutEffect` before paint. Do not restore from a passive effect.

After the cart is hydrated, if the stored lines match the cart, set the email and the applied coupons in one update, and pass the stored key into placement. `useCheckoutCoupons` drops applied coupons while the email is empty, so the email and the coupons have to land together.

If the stored lines do not match the hydrated cart, drop the record and leave the email and coupons empty.

A failed place leaves the record in place. Editing the email, a line, or the coupons drops it, including when the shopper changes the field and then changes it back. That matches the current visit rule.

A second tab has its own `sessionStorage`. It can still place a second order for the same cart.

### Worker-down test

Add one case to `apps/api/tests/integration/races.test.ts`. Do not add a route, and do not expire from the API.

Create an order, then move the clock past `expiresAt`. `payOrder` with `success` returns `payment_not_allowed`. Stock is unchanged. The order is still `awaiting_payment`, and payment is still `pending`. `completedOrdersCount` and `abandonedOrdersCount` are unchanged.

Then `expireNextDueOrder` on that later clock returns the order with `expired: true`. Stock is back. Payment is `expired`. `abandonedOrdersCount` is 1.

### Docs

Replace the checkout sentence in `LIMITATIONS.md` that says the key lives only for the visit and is not recovered after reload. The new sentence: an unfinished place stores its key, email, and coupons in `sessionStorage` for that tab; a reload of the same cart reuses the key; a second tab does not see it; changing the email, the lines, or the coupons drops it; a successful place removes it. Keep the sentence that checkout requires a quote and the API reprices on create.

Add these three limits:

- While the worker is down, the API refuses payment after `expiresAt` and does not change the order or the stock. Payment stays `pending` or `failed`, stock stays reserved, and the next worker tick expires and restocks, 100 orders a minute per worker.
- A failed confirmation stays `pending` and is retried every minute, with no cap. A row that never succeeds is claimed before new mail and keeps one slot in that batch of 100. The send runs inside the database transaction, so a crash after the sender accepts the message and before commit can deliver it twice.
- There is no health check. Another API or worker is safe because of the row locks. Postgres being down stops the API, the worker, and the shop's live reads.

`DEPLOYMENT.md`, on the payment-provider step: a real provider needs its own idempotency key, and a charge that succeeded while the paid-order commit failed needs a later reconciliation pass. Do not name a vendor or add config.

`docs/architecture.md`, the browser storage bullet: a refresh still clears the email and coupons, except when this tab has an unfinished place. That attempt is `desk-supply-place` in `sessionStorage`. Say the worker-down stock hold in the local-shape paragraph: pay is refused after `expiresAt` even when no worker is running, and only the worker writes `expired` and restocks.

`DECISIONS.md`: one line for the sessionStorage attempt, and one line that expiry stays on the worker while it is down.

`docs/ui-context.md`, the checkout bullet: after **Place order**, a reload in that tab shows the same email and coupons and sends the same key. A reload before **Place order** is still empty. A second tab does not share the attempt.

`TESTING.md`: the new integration case, in the API and worker integration paragraph.

`docs/project-overview.md`: only if a sentence still says a reload cannot reuse the key. Do not add a new product rule.

## Dependencies

- Unit 16 (idempotent place)
- Unit 17 (the visit-scoped key this unit extends)
- Unit 19 (success clears the form; a refresh that never placed stays empty)
- Unit 14 (the reviewer files this unit edits)

No new package.

## Out of scope

- Expiring or restocking from the API
- A startup sweep, a dead-letter status, an attempt cap, or moving the send out of the transaction
- Redis, a circuit breaker, health checks, metrics, or a payment provider
- Pay and refund idempotency keys
- Sharing the attempt across tabs, or remembering a form that never pressed **Place order**
- Unit 20 (order snapshot). It stays specced and unimplemented

## Decisions

- New planner row 21. Unit 20 stays specced and is not part of this unit.
- Unit 17 left reload recovery undecided. This unit stores an attempt only after **Place order**. A refresh of a form that was only filled in stays empty, which keeps unit 19.
- `sessionStorage`, not `localStorage`. The cart already syncs across tabs; the place attempt does not. A second tab can still double-place, and `LIMITATIONS.md` says so.
- The worker remains the only writer of `expired` and of restock. The new test shows the gap while the worker has not run. The docs name it. No second expirer.
- Email keeps retrying with no cap. That is how a temporary failure does not drop the notification. The poison-row and double-delivery cases are written limits, not new statuses.

## Open questions

- None

## Verify when done

- [ ] A lost place response, then a remount with the same cart, sends the same `Idempotency-Key` and shows the same email and coupons
- [ ] A remount with no stored attempt leaves the email empty and the coupons empty
- [ ] Changing the email, a line, or the coupons, including changing it back, drops the key
- [ ] A successful place removes `desk-supply-place`
- [ ] The stored attempt is not dropped before the cart has hydrated
- [ ] The integration case refuses pay after `expiresAt`, leaves stock and both counters unchanged, then expiry restocks and increments `abandonedOrdersCount`
- [ ] `LIMITATIONS.md`, `DEPLOYMENT.md`, `DECISIONS.md`, `TESTING.md`, `docs/architecture.md`, and `docs/ui-context.md` match the sentences above
- [ ] No API, worker, domain, or schema change besides the integration test
- [ ] No TypeScript errors
- [ ] No console errors
- [ ] Responsive at mobile and desktop: N/A
- [ ] Project build passes
