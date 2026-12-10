# Unit 16: Reliability gaps

## Goal

Close the five production gaps around create, the orders list, expiry, clocks, and race tests. A repeated place with the same `Idempotency-Key` returns the original order and reserves stock once. `GET /orders` returns 20 orders at a time, and the shop's order-number search and date range are query params on that route. Expiry restocks in product-id order, the same order create and refund already use. Pay and expiry keep the process clock, and the reviewer docs say hosts that run more than one machine must keep those clocks synced. Overlapping HTTP requests cover the last-unit create and the double refund.

## Design

No new screen and no restyle. The orders table, cards, status pills, Pay now, and the empty copy stay. The list gains the shop's existing Load more control under the card. Search still waits 300ms, then asks the API, the same pause as the product search. Changing the search or the date range drops the loaded pages and loads the first 20. Load more appends the next 20 until `nextCursor` is null. The count is the match total, still worded `Showing N orders` or `Showing 1 order`.

Place order already ignores a second click while a request is in flight. The shop generates one key for that email, those lines, and those coupons, and it reuses the key if the shopper tries again after a failed response. Editing the email, a line, or the coupons drops the key. The next place generates another one. A successful place still clears the cart and opens `/orders/:id`.

There is no product UI for the clock note or the expiry sort.

## Implementation

### Idempotent place

`POST /orders` requires the header `Idempotency-Key`. Missing, blank, or longer than 200 characters is HTTP 400 `{ code: "invalid_idempotency_key", message: "An idempotency key is required." }`. Quote, pay, and refund do not read the header.

Add nullable `idempotencyKey String? @unique` on `Order`, in a new Prisma migration. Postgres allows many nulls under that unique constraint. Domain `createOrder` takes an optional `idempotencyKey`. Callers that omit it, including the existing domain tests, keep today's behavior and store null. The HTTP route always passes the header value.

Inside the create transaction, before any stock decrement:

- No stored row for that key: create as today and store the key on the inserted order.
- A stored row whose email, line product ids and quantities in position order, and coupon codes in request order match this body: return that order. Do not decrement stock, do not insert a second order, and do not change customer counters.
- A stored row that does not match: `{ ok: false, code: "idempotency_conflict", message: "This idempotency key was already used for a different order." }`. The API maps that code to 409. Stock is unchanged.

A replay returns HTTP 201 and the same order body as the first success. The order id is the original id.

Two overlapping requests with the same key can both miss the lookup. The unique index lets one insert commit. The other transaction rolls back, including any stock decrement it made. After that rollback the API reads the key again. When the stored row matches the body, it returns that order with 201. When the stock decrement loses and the key is not stored yet, the response stays 409 `insufficient_stock`. A retry after the winner commits takes the lookup path and returns the original order.

A business failure before insert (unknown email, bad coupon, missing rate, insufficient stock with no stored key) stores nothing, so the same key can be used for a later attempt.

### Paged orders list

`GET /orders` no longer returns every order. The body is:

```json
{
  "orders": [],
  "total": 0,
  "limit": 20,
  "nextCursor": null,
  "previousCursor": null
}
```

Each order object stays the current detail shape, including lines, money, both statuses, and `actions`. `total` is the match count before the page. `limit` is 20 and is not a query parameter.

Query, validated like the catalog query:

- `q` is optional, at most 100 characters. Blank means no text filter. A leading `#` is stripped. The match is a case-insensitive substring of the order id.
- `range` is optional: `all`, `30d`, or `6m`. Missing means `all`. `30d` keeps `createdAt >= now - 30 days` of 24 hours. `6m` keeps `createdAt` at or after the same calendar shift the shop uses today: copy `now`, then `setMonth(month - 6)`. The API clock computes that window. The shop sends the range token, not a timestamp.
- `cursor` is optional. An unreadable cursor is 400 `{ code: "invalid_cursor", message: "The page cursor is not valid." }`.

The page is newest first: `createdAt` descending, then `id` descending. The cursor is an opaque base64url JSON keyset on that pair, with a next or previous direction, following `apps/api/src/catalog/catalog-cursor.ts`. The shop uses `nextCursor` only. There is no Previous control.

`GET /orders/:id` is unchanged.

The orders screen stops filtering a full list in memory. It requests this route, appends with Load more, and uses the API `total` for the count. The toolbar, the table, the narrow cards, and both empty messages stay. The list request moves to the client, the same way the shop loads the catalog, so the search and the date select can change the query. Pay now, row navigation, and thumbs stay.

### Expiry lock order

In `expire`, sort the lines by `productId` with `localeCompare` before adding stock back. Use the same sort `markRefunded` already uses. Quantities, the abandoned counter, and which orders are claimable stay as they are. Create, refund, and expiry then lock product rows in one order, so a create and an expiry that share products wait instead of deadlocking. Two expiries of orders whose lines were stored in opposite orders wait the same way.

Do not add a test that tries to force a deadlock. That race is timing-dependent. Cover the sort with an expiry of two lines whose stored positions are the reverse of product-id order, and assert both products get their quantity back once.

### Clocks

Do not replace `new Date()` and do not compare `expiresAt` to Postgres `now()`. Tests freeze the injected clock so they do not wait ten minutes. A skewed host clock can still accept a payment that another machine would refuse.

Write that limit down:

- `LIMITATIONS.md` — the API and the worker compare `expiresAt` to the clock of the process doing the work. Machines that run more than one API or worker have to keep those clocks synced.
- `DEPLOYMENT.md` — add that requirement beside the existing note about running more than one API instance and more than one worker.
- `DECISIONS.md` — the clock stays injectable so tests can move `expiresAt` without sleeping. Synced host clocks are the production assumption.
- `docs/architecture.md` — one sentence in the local-shape and production-shape section, with the same assumption.

### Tests

Keep `apps/api/tests/integration/races.test.ts` as it is, including pay-then-expiry.

Add HTTP coverage in `apps/api/tests/e2e/http.test.ts`:

- Two overlapping `POST /orders` for `last-unit` quantity 1, with two different idempotency keys. One response is 201, the other is 409 `insufficient_stock`, and the stock ends at 0.
- Two overlapping `POST /orders` with one shared key and the same body, against a product that has stock for both. Both responses are 201 with the same order id, one order row exists, and stock moves by that quantity once.
- The same key with a different line is 409 `idempotency_conflict`, and stock stays at the first reservation.
- A missing `Idempotency-Key` on `POST /orders` is 400 `invalid_idempotency_key`.
- Two overlapping refunds of one paid order. One response is 200, the other is 409 `refund_not_allowed`, and the product is restocked once.
- A list of more than 20 orders returns 20, a `nextCursor`, and a `total` of the full match. The next cursor returns the remainder. `q` matches an order id. `range=30d` drops an order whose `createdAt` is older than 30 days. A bad cursor is 400 `invalid_cursor`.

Existing `POST /orders` calls in the HTTP suite and in the shop send a key. Quote calls do not.

Update the context and reviewer files that describe the old list or the old create: `docs/architecture.md` (create transaction, list read, expiry restock order), `docs/project-overview.md` success criterion 9 (the list shows every matching order, 20 at a time), `docs/ui-context.md` (search, date range, Load more), `docs/code-standards.md` if it still says the list is an unbounded read, and `TESTING.md` (the new HTTP races and the idempotent place).

## Dependencies

- None beyond the units already in the repo. Prisma migration only. No new package.

## Out of scope

- A general idempotency library, a key on pay or refund, or a key expiry time. Pay and refund stay idempotent by order status.
- Server search of customer name, product name, or email. The text filter stays the order id.
- A Previous button, a page-size parameter, or access control on the list.
- Replacing the process clock with the database clock, NTP configuration in this repo, health checks, shutdown hooks, or rate limiting.
- A test that depends on Postgres raising a deadlock.
- Deleting the database-helper race tests.

## Decisions

- The header is required at HTTP and optional in the domain. Domain tests that never pass a key stay valid. Every shop place and every HTTP create sends a key, so a duplicate submit from the shop is one order.
- The same key with the same email, lines, and coupon codes returns the original order with 201. A different body is 409 `idempotency_conflict`. The unique column is what makes two in-flight requests safe. The loser rolls back, then reads the committed row.
- The orders page follows the catalog page: 20 rows, opaque cursors, `total` before the page, Load more, and a 300ms search pause. The date window is computed on the API from `all`, `30d`, or `6m`, using the same 30-day and `setMonth(-6)` rules the screen uses now.
- Expiry sorts by product id before restock. That is the whole deadlock fix. Create and refund already sort that way.
- Clock skew stays a deployment rule. The injected clock stays, because the expiry and pay tests move time by passing a clock.

## Open questions

- None.

## Verify when done

- [x] A second place with the same key returns the same order id and does not reserve stock again. A different body with that key is 409 `idempotency_conflict`.
- [x] Two overlapping creates with one key leave one order. Two overlapping creates of the last unit, with different keys, leave stock at 0 and only one order.
- [x] `GET /orders` returns at most 20 orders. Load more on `/orders` appends the next page. Search and Last 30 days / Last 6 months change the request, and the count is the match total.
- [x] An expired order whose lines were stored in the opposite of product-id order restocks every line once.
- [x] `LIMITATIONS.md` and `DEPLOYMENT.md` say multi-instance hosts must use synced clocks. Pay and expiry still use the injected clock.
- [x] Two overlapping refunds through HTTP restock once, and the loser is 409 `refund_not_allowed`.
- [x] Existing pay-then-expiry integration test still passes.
- [x] `pnpm build` passes.
- [x] No TypeScript errors.
- [x] The orders screen was exercised in the browser: first page, Load more, search, and both date ranges.
- [x] Responsive at mobile and desktop: the orders list still stacks below 1024px, and Load more stays usable.
- [ ] Place was exercised once in the browser, including a retry that reuses the key. The HTTP and shop tests cover that retry.
