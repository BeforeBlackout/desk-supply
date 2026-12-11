# Architecture Context

Order rules live in one domain package. The Next.js app is a UI. The Nest API serves it. A Nest worker expires unpaid orders, queues and sends confirmation email, and refreshes stored FX and VAT. Postgres is the durable record. `packages/simulated` stands in for FX and VAT with no network call. Nothing in this system authenticates a user.

## Stack

| Layer | Technology | Role |
| --- | --- | --- |
| Monorepo | pnpm, Turborepo | Install and run `apps/web`, `apps/api`, `apps/worker`, `packages/domain`, `packages/data`, `packages/simulated` |
| UI | Next.js, React, Tailwind CSS | Shopper flow and the all-orders list. Port 3000 |
| HTTP API | NestJS | Browse, create, pay, refund, list, and detail. Port 3001 |
| Worker | NestJS | Cron sweep for unpaid expiry, unsent email, and stored FX and VAT. Port 3002 when `PORT` is unset. Prisma disconnects on shutdown |
| Domain | `@e-commerce/domain` | Pricing, coupons, stock, status transitions, rate refresh, and ports |
| Database | Prisma, PostgreSQL 16 | Customers, products, orders, payment attempts, email outbox, FX quotes, VAT rates |
| Rates | `@e-commerce/simulated` | In-process FX and VAT stand-ins. No HTTP server |
| Email | Fake mailer | Writes a tagged log line. No SMTP provider |
| Payment | API command | The shopper chooses success or failure. No payment provider |
| Auth | None | Registration, login, and access control are out of scope |

Postgres is already the local database, and the API and worker already exist as separate processes. The domain package is already the composition root (`createDomain(ports)`). Redis is not added. The email-outbox table is the durable queue. The worker writes one row per confirmed, paid order and sends it. The payment request does not, so the first send can wait up to about one minute. A confirmation fails permanently after three unsuccessful send attempts (`failed`). An unreadable payload fails on the first claim and is not retried. Live clocks use Postgres `now()`. FX quotes and VAT rates in Postgres are the rate cache. The shop does not cache order reads.

## System Boundaries

- `apps/web` — Screens and server-side calls to the Nest API. No Prisma, no domain imports, no simulated rates package, no mailer.
- `apps/api` — HTTP adapters. Opens transactions, reads stored FX while browsing, and reads stored FX and VAT while creating an order. A successful payment commits on its own, then logs `order.paid`. That request does not write the email outbox and does not send mail. Does not expire orders and does not query the simulated services. Every response echoes `X-Request-Id` and writes one JSON request line.
- `apps/worker` — The only process that sets payment to `expired`, the only process that queries FX and VAT, and the only process that writes and sends confirmation email. Email is its own minute cron. Uses the same domain services as the API. Each cron writes one JSON tick line, including an empty minute.
- `packages/simulated` — In-process FX and VAT. Success values are deterministic: `1 GBP = 1.17 EUR`, inverse `1 / 1.17` at decimal scale 10, GB VAT `20%`, IE VAT `23%`. Each call can also report `429` or down. No database, no Nest, and no domain imports.
- `packages/domain` — Use cases and ports: repositories, rate sources, mailer, clock. No Nest, Prisma, or HTTP client imports.
- `packages/data` — Prisma schema, client, and repository adapters that implement the domain repository ports.
- `docs/` — Product and engineering context. Not runtime.

The API and the worker each wire `createDomain` with their own port implementations. Only the worker receives the simulated FX and VAT sources. Tests replace those sources, the mailer, and the clock ports.

```mermaid
flowchart LR
  browser[Browser] --> web[apps/web]
  web --> api[apps/api]
  api --> domain[packages/domain]
  worker[apps/worker] --> domain
  worker --> simulated[packages/simulated]
  domain --> data[packages/data]
  data --> pg[(Postgres)]
  worker --> mail[Fake mailer]
```

### Request and sweep paths

- Browse: web calls the API with `GBP` or `EUR`. A shop request may also pass a search string, a price order (`asc` or `desc`), and a cursor. The domain prices every stored product, drops any with neither price, filters by name or category, sorts by the priced amount then id, and returns 20 rows. The body includes the match total and the next and previous cursors. The shop keeps the rows it has and appends the next cursor. A cart or checkout request passes product ids and gets those rows in one response, with no page. Prices are ex-VAT in the requested currency. The route does not load a customer, does not snapshot anything, and does not query the simulated FX service. An unknown id is omitted. A missing quote row that a conversion needs is a domain Result, `fx_quote_not_stored`. The catalog route answers HTTP 500 `{ code, message }` and returns no product list. An unreadable cursor is HTTP 400.
- Quote: `POST /orders/quote` prices the same request, including the stock check, and writes nothing.
- Create: `POST /orders` requires `Idempotency-Key`. The API opens one database transaction. Inside it, a stored key that matches the email, lines, and coupon codes returns that order and reserves nothing. A stored key with a different body is `idempotency_conflict`. Otherwise the domain checks the single matching email, prices the lines, applies the coupons in order, decrements stock with a conditional update, and inserts the order with the key, the FX rate used, the VAT rate, the minor-unit totals, the applied coupon list, each line's position, and `expiresAt` ten minutes out. A business failure rolls the transaction back. No payment attempt and no email row are written. Two in-flight requests with the same key rely on the unique column: the loser rolls back and then returns the committed order when the body matches.
- List: `GET /orders` returns 20 orders, newest first (`createdAt`, then `id`), plus `total`, `limit`, `nextCursor`, and `previousCursor`. `q` is a case-insensitive order-id substring, with one leading `#` removed. `range` is `all`, `30d`, or `6m`, measured from Postgres `now()` via the clock port. An unreadable cursor is HTTP 400. The shop keeps the rows it has and appends the next cursor.
- Pay success: one transaction sets the order to `confirmed`, payment to `paid`, increments `completedOrdersCount`, and appends a payment attempt, only while `expiresAt` is still ahead of database time. The HTTP response returns after that commit. The API then logs `order.paid` with the order id. A later success on that paid order returns the stored order and does not log again. Nothing listens, and no email row is written. The worker queues the confirmation on a later pass.
- Pay failure: one transaction sets payment to `failed`, appends the attempt, and leaves stock reserved, while `expiresAt` is still ahead. The shopper can retry. No email row and no event.
- Worker expiry: every minute, each worker instance claims due unpaid orders (`awaiting_payment`, payment `pending` or `failed`, `expiresAt` in the past) with `FOR UPDATE SKIP LOCKED`, sets payment to `expired`, restocks in product-id order, and increments `abandonedOrdersCount`. A paid order is not claimed. Up to 100 orders per tick. A claimed row that does not expire is skipped for the rest of the tick and is not treated as an empty queue. Email sending is not part of this tick. A tick that is still running skips the next fire of that same cron (`waitForCompletion`).
- Worker email: a separate minute cron. Each pass claims up to 100 rows, pending confirmations first, then the oldest confirmed paid order that has no outbox row. The claim is `FOR UPDATE SKIP LOCKED`, one transaction per row. Ids already handled in that pass are skipped, so a row is tried once per minute. A thrown send rolls the transaction back, records that order id, and continues the tick without retrying it until the next minute. The fake mailer fails about 30% of the time on each attempt; a failure keeps the row `pending` until the third unsuccessful attempt, which sets `failed`. An unreadable confirmation payload marks that outbox row `failed` immediately, does not call the mailer, does not count toward those three attempts, and does not throw. A success logs `order-email` with the order id and recipient. A `sent` or `failed` row is not claimed again. A failed send leaves the order `confirmed` and the payment `paid`. A refund does not change this cron. An order refunded before it has an outbox row is no longer confirmed and paid, so it is not queued. A row that already exists is left as it is, and a pending row is still sent. A tick that is still running skips the next fire of that same cron (`waitForCompletion`).
- Rate refresh: the worker queries simulated FX every 30 minutes and simulated VAT once a day, then updates the stored rows. Each query returns a Promise and resolves after 200ms, including `429` and down. One attempt per query. On `429` or down, the last stored number and `fetchedAt` stay. Shopper requests do not wait for this query. A tick that is still running skips the next fire of that same cron (`waitForCompletion`).
- Refund: `POST /orders/:id/refund` with `{}` opens one transaction. It matches a confirmed, paid order, sets both statuses to `refunded`, and adds each line's quantity back in product-id order. It does not change customer counters, payment attempts, or the email outbox. A second refund, and the request that loses two overlapping refunds, is 409 `refund_not_allowed` and restocks nothing. The HTTP response returns after that commit. Only the request that refunded the order then logs `order.refunded` with the order id. Nothing listens. Reads of a confirmed, paid order include `actions` `["refund"]`. A refunded order has `actions` `[]`.
- Read an existing order: use the stored snapshot only. Do not read a newer FX quote or VAT rate back onto that order.

## Storage Model

- **PostgreSQL**: customers and products already stored. Coupons are `DiscountCoupon` rows on the customer. Prices are a 1:1 `PriceList` row on the product (`gbpMinor` and `eurMinor` nullable). `Customer.email` is indexed and not unique. Orders, order lines, applied-coupon rows, payment attempts, and one email-outbox row per order. `Order.idempotencyKey` is unique and nullable. One FX quote per direction and one VAT rate per country. Money is integer minor units. The FX quote `rate` is `Decimal(20, 10)`. The order `id` is the order number. An order snapshots `customerName` and `customerEmail` from place time, currency, delivery country, a nullable FX rate (`Decimal(20, 10)`), VAT as an integer percent, discount total, VAT total, payable total, `expiresAt`, order status, and payment status. Applied coupons are `OrderAppliedCoupon` rows (`orderId`, `position` starting at 0, code, percent, category) with no foreign key to `DiscountCoupon`. Each line snapshots its position in the request, product id, name, category, quantity, unit net, discount, VAT, line total, and whether that unit was converted. Position is unique per order. Each pay attempt is its own row (`success` or `failure`), with at most one `success` per order. The outbox stores the order id, the confirmation payload as JSON (built from that buyer and line snapshot), `pending` / `sent` / `failed`, the attempt count, and an optional last error. Each FX quote and VAT rate stores the last success number, `fetchedAt`, and the latest attempt outcome. Postgres checks reject illegal status pairs, the wrong country/currency pair, a second successful payment, and out-of-range amounts. `Product.inStock` may be negative.
- **Logs**: the API and the worker write JSON to stdout. Each API request logs method, path (no query string), status, duration, and the error `code` when the body has one, and echoes `X-Request-Id`. A query at 100ms or slower logs its duration and SQL text, without bound parameters. Each worker tick logs a summary, including an empty minute. The delivery trace is still `order-email` (attempt, failed, or sent, with the order id and recipient). Pay logs `order.paid` and the order id. A refund logs `order.refunded` and the order id. Nothing listens to those lines. There is no blob store and no email status on screen. The line shapes are in the root README.
- **Process memory**: the shop does not cache order list or detail. Each read hits the API with `cache: "no-store"`. Place, pay, and refund still `revalidatePath` for soft navigation. At `expiresAt`, the list and detail remove payment controls and read the order again. Only the API can authorize a payment, and only the worker saves expiry and restocks. Catalog, quotes, and customer lookup are not cached either. There is no Redis. Email has no process memory. A restart keeps the paid order, and the worker queues or retries the confirmation from Postgres until `sent` or `failed`. FX and VAT stay on their rows.
- **Browser**: the shopper's cart lines (product id and quantity) and selected currency in `localStorage` under `desk-supply-cart`. The cart provider keeps them in React state, hydrates from storage in the browser (`use(browser())` + `useLayoutEffect` before paint), and follows other tabs through the `storage` event. A refresh keeps them. Checkout email and applied coupons stay with the current order, including while that page is hidden. A refresh still clears the email and coupons, except when this tab has an unfinished place. That attempt is `desk-supply-place` in `sessionStorage`. A successful place clears the email, the coupon field, the applied coupons, and any coupon error in the same update as the cart, and restores the currency from before the customer match, before the order page opens. Leaving checkout without placing keeps the email and coupons. The email and coupon fields do not use browser autofill. A coupon is listed only while a current line matches its category. A coupon with no category matches every line. There is no account, so this is the only cart record.
- **Orders list in the browser**: order mutations and payment conflicts in the same tab invalidate the loaded rows, even when Next preserves the page on soft navigation. The list reloads the first page for its active filters.

## Auth and Access Model

- There is no login, session, or user id.
- A shopper presents an email. The order belongs to the single customer row with that email. Zero matches or more than one match rejects the action.
- After place, the shopper opens that order at `/orders/:id`. `/orders` is the open all-orders list. There is no email-keyed shopper list.
- The all-orders list, pay, and refund are open on this local API. That is a known limitation. A production deployment has to put access control in front of those routes before they are exposed.

## Invariants

1. Pricing, coupon eligibility, stock rules, and status transitions are implemented in `packages/domain`. The API, worker, and web apps call those services. They do not reimplement the rules.
2. The worker is the only process that expires an order, queries FX and VAT, or writes and sends a confirmation. Expiry, email, and a rate refresh still in flight are outside the shopper's HTTP response.
3. Successful payment commits on its own. `order.paid` is logged after that commit. The payment request writes no outbox row. The worker writes and sends the confirmation in its own transaction. A send failure leaves the order `confirmed` and the payment `paid`. After three unsuccessful send attempts the outbox is `failed`. An unreadable payload is `failed` on that claim and is not a send attempt.
4. Order insert and the stock decrement commit in one transaction. Two concurrent creates cannot both reserve the last units of a product that disallows selling when out of stock. Create, refund, and expiry lock product rows in product-id order.
5. Stored money is integer minor units. Pages, payment, and the confirmation payload for an existing order use that order's snapshot, including after a later refresh changes the stored FX quote or VAT rate.
6. A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. Those counters record a successful payment and an unpaid expiry.
7. Browse reads stored FX quotes and does not read VAT. Checkout reads stored FX quotes and VAT rates. A failed refresh keeps the last stored number and records `rate_limited` or `down`. There is no in-tick retry, in-memory rate cache, or circuit breaker. On checkout, a missing VAT rate, or a missing FX quote that a line must use, is `rates_unavailable`. A quote that no line uses does not fail the order. On the catalog, a missing FX row that a conversion needs is `{ ok: false, code: 'fx_quote_not_stored', message }`. HTTP maps that to 500 `{ code, message }` with no product list.

## Local shape and production shape

Running locally: web, API, worker, and Postgres. Payment outcomes and full refunds are commands in the API. `packages/simulated` is the FX and VAT stand-in. The rate rows and the worker are real local components. The worker listens on 3002 when `PORT` is unset, waits for a still-running cron of the same method, and disconnects Prisma on shutdown. The worker writes the email outbox and the fake mailer logs `order-email` on each attempt (about 30% fail). `order.paid` and `order.refunded` are logs on the API. Nothing listens to either log. Both processes write JSON to stdout, including a line per API request and a line per worker tick. Pay and expiry use Postgres `now()`. Pay is refused after `expiresAt` even when no worker is running, and only the worker writes `expired` and restocks.

Before a real deployment, replace `packages/simulated` with a live FX and tax client behind the same source ports, replace the log mailer with a real sender while keeping the outbox and the three-attempt cap, and replace the shopper's success/failure command with a payment provider. The worker keeps the 30-minute FX refresh and the daily VAT refresh, and Postgres keeps the last good values. Add access control to the open list and mutation routes. Run more than one API instance and more than one worker; the row locks are what make the order sweeps safe. Prefer a unique normalized customer email. A rate-row race can disagree on `lastOutcome` for one moment. The API and the worker already write the JSON logs described above. A host collects that stdout.

## Open questions

- None. Testing is decided in `code-standards.md` and unit 11. CI is unit 13: Oxlint and GitHub Actions, with no deploy.
