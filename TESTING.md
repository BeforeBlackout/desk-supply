# Testing

The suites cover the order rules and the races that matter. They are not aiming at a coverage percentage.

## Layers

- API unit tests cover request-id acceptance, access-log level, a path with the query string removed, and the 100ms slow-query cutoff. A small Nest app checks that `X-Request-Id` is echoed or replaced. Worker unit tests cover the tick summary fields.
- Domain Vitest with fake ports, in `packages/domain/tests/`. Pricing, the catalog, create failures, pay, refund, expiry, email, and rate refresh. Expiry skip versus empty returns `{ id, expired }` or `null`. A thrown mailer becomes `ConfirmationSendError` with the order id. An unreadable confirmation payload marks that outbox row `failed` without calling the mailer, and the next delivery in the same world still sends a different order. There is no worker integration fixture for corrupt JSON. A missing catalog FX quote is `{ ok: false, code: 'fx_quote_not_stored' }` and does not throw. A previous catalog cursor returns the earlier window without duplicate ids. `payOrder` returns `{ ok: true, newlyPaid: false }` when `markPaid` returns null and the order is already confirmed and paid. A 100% coupon leaves that line's VAT and payable at 0 and charges only the other lines. An idempotent place returns the original order and reserves stock once. Replay requires an idempotency key: a match returns the stored order, a missing key is `order_not_found`, and a different body is `idempotency_conflict`. A different line or a swapped coupon order is `idempotency_conflict`. A create that stores nothing leaves the key free. The orders page returns 20, newest first, then the remainder. `q` matches an order id, including a leading `#`. `30d` and `6m` drop an order outside that window.
- API and worker integration against real Prisma, database `ecommerce_test`. Last-unit stock, overlapping refunds, pay versus expiry, expiry restock, an email left `pending` and then sent, and an always-failing mailer that reaches outbox `failed` after three attempts. A thrown mailer in one worker email tick is not retried for that order until a later tick. An expiry whose lines were stored opposite product-id order restocks each product once. Pay after `expiresAt` is `payment_not_allowed` and leaves stock and both counters unchanged until `expireNextDueOrder` restocks and increments `abandonedOrdersCount`. `pnpm test:db:prepare` creates that database, migrates it, and seeds it. It does not touch the `ecommerce` database.
- Nest HTTP e2e with Vitest and Supertest, in `apps/api/tests/e2e/` and `apps/worker/tests/e2e/`. Status codes and a body of `{ code, message }`. The API suite overlaps two creates for the last unit, two creates with one idempotency key, and two refunds. A missing, blank, or oversized `Idempotency-Key` is 400. The same key replays the order. A different line is 409. A key used on a create that stored nothing can place a later order. `GET /orders` returns 20, a next cursor, and the match total. The next cursor returns the remainder. `q` matches an order id, including a leading `#`. `range=30d` and `range=6m` drop an order outside that window. A bad cursor is 400. A catalog request whose conversion has no FX quote is 500 `{ code: 'fx_quote_not_stored', message }` with no product list, and that code is not `rates_unavailable`. Quote, pay, and refund do not require the header. Order cursor encode and decode are unit tests and do not need Postgres.
- Web Vitest and React Testing Library, in `apps/web/tests/`. Helpers and light component logic, with accessible queries and user-event. Order-read tests check the short lifetime for the list and for an open order, the long lifetime for a confirmed order, and that a failed read is not tagged. Place sends `Idempotency-Key` and leaves that key out of the body. The orders request sends `q`, `range`, and `cursor`, and omits an empty search and the `all` range.
- Playwright in repo-root `e2e/`. Smoke, plus placing an order, paying successfully, failing and then retrying, refunding, paying from the list, an unknown email, an ambiguous email, Caoimhe's euro order, the converted cable, stacked coupons, a second checkout that does not keep the previous email or coupon error, and the stock edges. One desktop Chromium worker, ports 3100 and 3101. The worker process is not started. Browser tests do not re-check cron timing.
- Web reliability regression tests cover out-of-order lookups and quotes, a new checkout key after edits, both lists' page resets and retries, cart repricing after failure, order read errors and read-only retry, and payment availability at a simulated deadline. Playwright covers a lost create response after a real commit at a mobile viewport (same key, same order, stock reserved once), a real payment conflict that refreshes the detail and list, not-found on both order routes, and refund keyboard trapping, dismissal, failure, and focus restoration at desktop width.

Refund tests assert that `completedOrdersCount` and `abandonedOrdersCount` stay unchanged. That is the decided rule.

## Commands

- `pnpm test` — domain, web, API, and worker unit tests. No Postgres.
- `pnpm test:integration` — API and worker integration.
- `pnpm test:e2e` — Nest HTTP e2e.
- `pnpm test:e2e:web` — prepare the test database, build the data package, the domain, the API, and the web app, then run Playwright. Install browsers once with `pnpm exec playwright install chromium`.
- `pnpm lint` — `oxlint --type-aware`, after `pnpm build`. The web config includes the `jsx-a11y` rules.

Local setup for the app itself is in [README.md](README.md).

## CI

Three GitHub Actions workflows. Nothing is deployed.

- A push to a branch other than `main` builds, lints, and runs unit tests (`.github/workflows/ci-push.yml`).
- A pull request into `main`, and a direct push to `main` whose commit is not already on a pull request, also run integration, Nest HTTP e2e, and Playwright (`.github/workflows/ci-main.yml`).
- Playwright can be started by hand (`.github/workflows/e2e.yml`).
- There is no path filter.
