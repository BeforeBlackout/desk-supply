# Unit 23: Domain hardening

## Goal

`packages/domain` treats an unreadable confirmation payload as a terminal outbox failure, returns a `Result` for a missing catalog FX quote instead of throwing, and requires an idempotency key on replay. Domain Vitest covers those paths plus the extra cases below. Catalog HTTP stays 500 with `{ code, message }`.

## Design

No product UI. Shop screens, pay, refund, expiry, mailer failure rate, and the three-attempt cap for a **mailer** failure stay as they are. This unit is domain rules and the catalog adapter that maps the new Result.

## Implementation

### Unreadable confirmation payload

`readPayload` still rejects a value that is not a confirmation snapshot. `deliverClaim` must **not** throw that as a generic `Error`.

On parse failure:

1. Call `recordConfirmationAttempt` with `status: 'failed'`, `lastError` the unreadable sentence (today: `Confirmation payload is unreadable.`), `sentAt: null`.
2. Do **not** increment `attemptCount` as a mailer try. This is corrupt JSON, not a send. Leave the stored attempt count as it was, or write the same count the claim already had.
3. Return `{ orderId, status: 'failed' }` so the worker’s existing loop pushes the id onto `handled` and continues the tick.

Do not wrap this path in `ConfirmationSendError`. That error stays for a thrown **mailer**. A `failed` row is not claimed again (unit 22). The next pending or unpaid-confirmation row in the same tick can proceed.

`insertConfirmation` still builds the payload from `confirmationPayload(order)`. That path stays typed and does not go through `readPayload`.

No worker code change is required if the domain returns `ConfirmationDelivery` with `status: 'failed'`. Do not add a worker integration fixture with corrupt JSON.

### Catalog FX as Result

`listCatalogPrices` returns `Result<CatalogPrices>` (success `{ ok: true, value }` or `{ ok: false, code, message }`).

When a priced row needs conversion and the FX quote is missing:

- `code` is `fx_quote_not_stored` (not `rates_unavailable`).
- `message` can stay the current sentence (`FX quote EUR→GBP is not stored.` with the pair filled in).
- Do not throw.

Do not add `fx_quote_not_stored` to the order HTTP map. Create-order missing FX/VAT stays `rates_unavailable` / 503.

`CatalogController` maps `ok: false` to HTTP **500** and body `{ code, message }` with no `products` list. Nest’s unhandled-throw 500 is no longer the path.

Update the Nest HTTP e2e that deletes `fx-eur-gbp` and expects 500: still 500, still no product list, `code` is `fx_quote_not_stored` (and still not `rates_unavailable`).

Domain catalog test that `rejects.toThrow` becomes an `ok: false` assertion.

### Replay requires a key

`replayIdempotentOrder` takes `OrderRequest & { idempotencyKey: string }`. Callers cannot omit the key at compile time. Do not add a runtime Result for a missing key and do not add a new failure code.

Keep:

- no stored row → `order_not_found`
- stored row, different email / lines / coupon order → `idempotency_conflict` (same message as today)
- match → present the stored order

`createOrder` still accepts an optional `idempotencyKey`. The API still calls replay only after `P2002` on that unique column.

### Domain tests (required)

**Behavior changes**

- Unreadable outbox payload: first `deliverNextConfirmation` returns `{ status: 'failed' }` for that order, outbox is `failed`, mailer is not called. A second paid order in the same world is still delivered on the next call (the failed row does not stall the queue).
- Catalog missing FX: `ok: false`, `code: 'fx_quote_not_stored'`, does not throw.
- Replay: matching key returns the order; missing stored key is `order_not_found`; different body is `idempotency_conflict`.

**Extra**

- Catalog `direction: 'prev'`: after a next page, a prev cursor returns the earlier window and does not duplicate ids.
- `payOrder` success: `markPaid` returns `null` and a following `find` shows confirmed/paid → `{ ok: true, newlyPaid: false }` (the race already in `payOrder`).
- Quote or create with a 100% coupon on a matching line: `remaining` and VAT on that line are 0; payable is the other lines only (or 0 if it was the only line).

Do not add domain guards or tests for empty lines, duplicate `productId`, or `quantity < 1`. HTTP 400 still owns those.

### Docs (on implement)

- `docs/architecture.md` — catalog conversion with no FX row is a domain Result, HTTP 500 `{ code: fx_quote_not_stored, message }`. Unreadable confirmation JSON marks the outbox `failed` immediately and does not throw.
- `docs/code-standards.md` — catalog FX failure is a Result, not a throw. Table: `fx_quote_not_stored` → 500 (catalog only). Business failures stay result objects.
- `TESTING.md` — the domain cases above. Catalog e2e asserts the code. No worker integration for corrupt JSON.
- Root `ARCHITECTURE.md` / `DECISIONS.md` only if the reviewer pages still say the catalog throws or that every domain failure is an order code.

## Dependencies

- Unit 3 (catalog prices)
- Unit 6 / 18 / 22 (confirmation claim, `ConfirmationSendError`, `failed` status)
- Unit 16 (idempotent replay)

No new package.

## Out of scope

- Splitting `DomainPorts` into required groups or dropping `required()`
- Splitting `order-services.ts`
- A unit-of-work port; create still relies on the API/worker transaction
- Country/currency pairing as a domain check (stays Postgres)
- Domain validation of empty/duplicate lines or quantity
- Changing the three-attempt mailer cap
- Worker integration for corrupt payload
- `apps/web/lib/catalog.ts` rounding helper
- Classic same-txn outbox on pay

## Decisions

- Unreadable payload is immediate `failed`, not a `ConfirmationSendError` and not a count toward the three mailer attempts. Corrupt JSON will never become readable; retrying it would block pending-first claims every minute.
- Catalog missing FX is `fx_quote_not_stored` and HTTP 500 so create-order `rates_unavailable` / 503 stays distinct and the existing 500 catalog contract stays.
- Replay requires `idempotencyKey` on the type. Missing key is a caller bug, not a new HTTP code.
- Extra tests are catalog prev cursor, already-paid `markPaid` null, and a 100% coupon. Worker layer stays domain-only for the poison pill.
- Port typing and file splits wait for a later unit.

## Open questions

- None

## Verify when done

- [x] Unreadable confirmation payload marks that outbox row `failed` and does not throw; the mailer is not invoked; a later `deliverNextConfirmation` in the same world can send a different order
- [x] Catalog missing FX is `{ ok: false, code: 'fx_quote_not_stored' }`; `GET /catalog` is 500 `{ code, message }` with no products; create-order missing FX is still `rates_unavailable` / 503
- [x] `replayIdempotentOrder` requires `idempotencyKey`; match / not found / conflict unchanged
- [x] Catalog previous-cursor, already-paid `markPaid` null, and 100% coupon tests pass
- [x] Domain Vitest, catalog HTTP e2e, `pnpm build`, and `pnpm --filter @e-commerce/domain test` pass
- [x] No product UI change
- [x] Worker email service is unchanged unless a compile break from `listCatalogPrices`’s new return type (it should not call catalog)
