# Build Planner

Overall schema for the project: ordered list of feature units.
Each unit becomes one spec file in this folder (`NN-kebab-name.md`).

Update this file when units are added, reordered, or specced.

The shop screens already exist. These units add the order backend, then connect those screens to it. There is no auth unit. Login and access control are out of scope, and the all-orders list stays open on purpose.

| # | Unit | What it builds | Depends on | Spec |
| --- | --- | --- | --- | --- |
| 1 | Order schema and seed | A migration creates orders, order lines, payment attempts, and the email outbox. A seed loads customers and products in the assessment shape. A fresh database migrates and shows those rows, with the order tables empty. | None | 01-order-schema-and-seed.md |
| 2 | Rates fake | `packages/simulated` returns the fixed FX and VAT values, and can report 429 or down. The worker stores both FX directions and both VAT rates. A failed refresh keeps the last numbers. The seed already contains them. | 1 | 02-rates-fake.md |
| 3 | Catalog prices | An API prices products ex-VAT in a requested currency (`GBP` or `EUR`) from the stored FX quote. A native price is used when it exists. A missing price is converted. A product with neither price is omitted and logged. A missing FX row that a conversion needs fails the request. | 1, 2 | 03-catalog-prices.md |
| 4 | Create order | Placing an order reserves stock, including an oversell when the product allows it, and returns lines, quantities, the matching-line discount, VAT, and the snapshotted total. A bad email, coupon, missing VAT, or last-unit conflict returns a failure result. A later rates change does not change the stored total. | 1, 2 | 04-create-order.md |
| 5 | Record payment | A failed attempt stays payable and keeps the reserved stock. A later success confirms the order, increments the completed count, and returns. After that commit the API emits `order.paid`. No email row is written and nothing sends mail. | 4 | 05-record-payment.md |
| 6 | Worker sweep | The worker queues one confirmation for each confirmed, paid order that has none. The first delivery try stays pending. The next minute sends it and logs `order-email`. A later run does not send it again. Payment is not delayed. Unpaid expiry is unchanged. | 5 | 06-worker-sweep.md |
| 7 | Refund order | A full refund of a confirmed order sets both statuses to refunded and restocks. Customer counters stay unchanged. Anything other than a full refund of a paid order is rejected. | 5 | 07-refund-order.md |
| 8 | Wire shop | The shop, cart, and checkout lines load catalog prices from the API for the selected currency, including a converted price and a fetch by stored ids. Done with unit 3. Discount, VAT, and place order stay in unit 9. | 3 | 03-catalog-prices.md |
| 9 | Wire checkout | The shopper reviews lines, discount, VAT, and the total, then places a real order. One customer coupon and the stored country replace the local coupon stack and country picker. An unknown email is shown and creates no order. The card layout stays. | 4, 8 | 09-wire-checkout.md |
| 10 | Wire orders | The open all-orders list reads the API. An order screen shows both statuses, the snapshotted breakdown, and only the pay or refund action that status allows. List Pay now starts a successful payment; detail keeps success/failure and the refund dialog. | 5, 7, 9 | 10-wire-orders.md |
| 11 | Automated tests | Domain Vitest (exhaustive business logic), Postgres `ecommerce_test` integration (including stock/refund/pay-vs-expiry races), Nest HTTP e2e, web Vitest + React Testing Library (utils + light components), and a thin Playwright smoke (shop, checkout, one order). Context docs record the pyramid. | 6, 7, 10 | 11-automated-tests.md |
| 12 | Browser e2e flows | Playwright in repo-root `e2e/` expands beyond smoke: place order, pay success, pay failure then retry, refund, list Pay now, and blocked unknown/ambiguous email — against the real local stack. | 10, 11 | 12-browser-e2e-flows.md |
| 13 | CI (GitHub Actions) | Root Oxlint config for the whole repo. GitHub Actions: build, lint, and unit tests on push; full gate (those plus integration, Nest HTTP e2e, and Playwright) on a pull request into main and on a direct push to main; Playwright by hand. No path filters and no deploy. | 11, 12 | 13-ci-github-actions.md |
| 14 | Assessment write-up | Reviewer files linked from the README: production architecture, decisions, assumptions, limitations, testing, and production steps. README holds the stack and local setup. `docs/seed-overview.md` lists customers, coupons, and the product edges. `AI_USAGE.md` is a short spec-driven prefill. | 10, 12, 13 | 14-assessment-write-up.md |
| 15 | Fill AI usage | `AI_USAGE.md` groups development, research, refactor, issue investigation, testing, and schema analysis. | 14 | AI_USAGE.md |
| 16 | Reliability gaps | Idempotent place via `Idempotency-Key`, a page of 20 on `GET /orders` with the shop search and date range on that route, expiry restock in product-id order, a synced-clock limitation, and overlapping HTTP tests for the last unit and the double refund. | 6, 10, 11, 14 | 16-reliability-gaps.md |
| 17 | Web reliability | Current-input checkout quotes, cancellation of stale customer lookups, recoverable pagination and reads, fresh payment availability, keyboard-modal refunds, and checkout retry and lint coverage. | 9–13, 16 | 17-web-reliability.md |
| 18 | Worker tick robustness | A worker tick that throws on send, hits a unique conflict, or skips an expiry claim still finishes the batch and does not retry that order until the next minute. Overlapping crons wait. The process listens on 3002 and disconnects Prisma on shutdown. | 6, 11 | 18-worker-tick-robustness.md |
| 19 | Checkout reset after place | After a successful place, checkout drops the email, applied coupons, and any coupon error before the order page opens. The email and coupon fields do not use browser autofill. Leaving without placing keeps them. | 9, 17 | 19-checkout-reset-after-place.md |
| 20 | Order snapshot integrity | An order stores the buyer name and email from place time, and applied coupons as snapshot rows. Postgres rejects an illegal status pair, currency pair, second successful payment, or out-of-range amount. The shop and the order JSON stay the same. | 4, 5, 6 | 20-order-snapshot-integrity.md |
| 21 | Reload placement and outage limits | An unfinished place keeps its idempotency key, email, and coupons in `sessionStorage` for that tab, so a reload does not reserve stock twice. Reviewer docs state worker-down stock, email retry without a cap, and payment-provider reconciliation. One integration test shows pay refused after `expiresAt` until the worker expires the order. | 14, 16, 17, 19 | 21-reload-placement-and-outage-limits.md |
| 22 | Reliability hardening | Confirmation email caps at three attempts then `failed`. Shop order reads drop the per-process Next cache. Pay and expiry use Postgres `now()`. Docs name the outbox discovery lag, keep pay/refund as logs, and note email uniqueness as a future constraint. | 6, 14, 16, 17, 21 | 22-reliability-hardening.md |
| 23 | Domain hardening | Unreadable confirmation JSON marks the outbox `failed` immediately. Catalog missing FX is a Result (`fx_quote_not_stored`) mapped to HTTP 500. Replay requires an idempotency key. Domain tests cover those paths, catalog prev cursor, already-paid `markPaid` null, and a 100% coupon. | 3, 6, 16, 18, 22 | 23-domain-hardening.md |
| 24 | Confirmation lease, health, and rate lock | The worker commits a confirmation claim (`claimedAt`, attempt incremented) before it sends. A tick takes at most 80 pending rows, then discoveries, out of 100. `GET /health` on the API and the worker runs `SELECT 1`. Each FX or VAT refresh locks that row, queries, then writes. Pay still writes no outbox row. | 6, 18, 22, 23 | 24-confirmation-lease-health-and-rate-lock.md |
| 25 | Request logging | The API and the worker write JSON logs to stdout. Every API request logs method, path, status, duration, and error code, and echoes `X-Request-Id`. Queries at 100ms or slower log SQL text without parameters. Each worker tick logs a summary. | 5, 6, 14 | 25-request-logging.md |

## Ordering rules

- Dependencies first — never build on something that does not exist yet
- Security and access control before the features they protect
- Backend before frontend wiring
- UI shells with placeholder data before real API calls
- Install a package in the unit that first unlocks real behavior

## Assessment coverage

- Browse, create, email check, one eligible coupon, UK and Ireland, standard VAT, and the reviewed total: units 3, 4, 8, and 9.
- Simulated success and failure, retry, and a 10-minute expiry that does not need the browser: units 5, 6, and 10.
- Confirmation email after payment, without delaying it, kept across a failed delivery, and simulated: unit 6. The worker writes the outbox row from the paid order and sends it. The first try fails and the next minute sends it. Unit 5 still only emits `order.paid`.
- Full refund only, simulated: units 7 and 10.
- List, detail, both statuses, and the allowed actions: unit 10. The list is the open all-orders list; place opens `/orders/:id`.
- Local run, seed data, and setup instructions: units 1 and 14.
- Architecture diagram, implemented versus simulated versus production, decisions, assumptions, and limitations: unit 14, as separate reviewer files linked from the README.
- Automated tests of the important scenarios: unit 11 (domain focus, integration, Nest e2e, web unit, Playwright smoke). Fuller browser e2e: unit 12. CI (Oxlint, build, unit tests on push, full gate on main, Playwright by hand): unit 13. Earlier units do not add tests.
- AI-use summary: unit 15 fills `AI_USAGE.md` with development, research, refactor, issue investigation, testing, and schema analysis.
- Separate API and worker, restart-safe email, and concurrent stock: units 4, 5, and 6. Unit 16 closes the remaining gaps: duplicate place, the unbounded orders list, expiry lock order, synced clocks as a written limit, and HTTP races. No extra infrastructure unit beyond 13’s Actions workflows. Those workflows lint, test, and build. They do not deploy.
- Web follow-up: unit 17 covers stale checkout requests, recovery from failed reads and pagination, payment action freshness, refund keyboard behavior, and regression coverage. It keeps the existing API contracts.
- Worker follow-up: unit 18 covers tick overlap, per-row continue, expiry skip versus empty, a thrown send that is not retried in the same minute, and worker shutdown on 3002. It does not change the mailer rule or the outbox statuses.
- Checkout follow-up: unit 19 is live. A successful place clears the preserved email, coupons, and coupon error before the order page opens. The email and coupon fields do not use browser autofill. Leaving without placing keeps them. Unit 18 is implemented. Unit 15 is filled in `AI_USAGE.md`.
- Order snapshot: unit 20 is implemented. An order freezes the buyer name and email, stores applied coupons as rows, and Postgres rejects an illegal status, currency pair, second successful payment, or out-of-range amount. The shop and the order JSON stay.
- Reload and outage limits: unit 21 is implemented. An unfinished place survives a reload in the same tab. The reviewer docs name a down worker, uncapped email retry, and a future payment reconciliation pass. Expiry stays on the worker.
- Reliability hardening: unit 22 caps confirmation retries, removes the shop order cache, uses database time for pay/expiry, and updates the reviewer docs for those choices.
- Domain hardening: unit 23 is implemented. Unreadable confirmation JSON fails the outbox row immediately. Catalog missing FX is a Result and HTTP 500 `fx_quote_not_stored`. Replay requires the key on the type. Port splits and `order-services` splits stayed out of that unit.
- Confirmation lease: unit 24 is implemented. The worker commits the claim before send, caps pending retries at 80 of 100, adds `GET /health` on the API and the worker, and locks each rate row for that refresh. Pay still writes no outbox row.
- Request logging: unit 25 is implemented. The API and the worker write JSON logs to stdout, with a request id, a line per request, slow SQL text, and a summary per worker tick. The root README lists the lines. They are not a limitation or a deployment step.
- Partial refunds, real payment/email/FX providers, login, customer or product management, and cloud deploy: no unit. They are out of scope. Unit 13 does not deploy.

## Notes

- The Desk Supply screens and `docs/assets/` are the UI shell. Units 8–10 wire data into them. They do not restyle them. The supplied screens are the 1280px design. Narrower viewports reflow that same layout, as described in `docs/ui-context.md`. There is no separate small-screen unit.
- `apps/web/lib/catalog.ts` is the local prototype, not the database seed. Unit 1 seeds the assessment fields: country, currency, minor prices, stock, and customer coupons.
- Install class-validator in unit 3, the first unit that validates a request. Unit 1 adds the model classes beside the Prisma schema.
- New tables ship as Prisma migrations. Do not use `db push` for them.
- The rate cache is the Postgres rows from unit 2. Do not add an in-memory cache, an in-tick retry, or a circuit breaker. A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`.
- Checkout looks up the customer by email, quotes and places through the API, and applies that customer's coupons in order. The orders list and order page read stored orders. Pay records success or failure and emits `order.paid` after commit. The worker expires unpaid orders each minute. Unit 6 is live: the worker queues and sends the confirmation, and the payment request still writes no outbox row. Unit 7 is live: a full refund restocks and emits `order.refunded`, and it does not change customer counters. Unit 9 and 10 are live on the shop. Unit 11 is live: domain Vitest, Postgres integration, Nest HTTP e2e, web RTL, and Playwright smoke. Unit 12 is live: shopper flows split across `e2e/orders.spec.ts`, `payment.spec.ts`, `coupons.spec.ts`, `checkout.spec.ts`, and `stock.spec.ts`. Unit 13 (CI) is live. Unit 14 (write-up) is in place. Unit 15 is filled in `AI_USAGE.md`.
- Publishing the GitHub link is a delivery step, not a build unit.
- Unit 14 is the reviewer write-up: root `README.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `ASSUMPTIONS.md`, `LIMITATIONS.md`, `TESTING.md`, `DEPLOYMENT.md`, `AI_USAGE.md`, and `docs/seed-overview.md`. Unit 15 has filled the AI examples. Unit 16 is the reliability gaps. The assignment brief stays `ASSESMENT.md`.
