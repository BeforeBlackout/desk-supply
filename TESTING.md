# Testing

The suites cover the order rules and the races that matter. They are not aiming at a coverage percentage.

## Layers

- Domain Vitest with fake ports, in `packages/domain/tests/`. Pricing, the catalog, create failures, pay, refund, expiry, email, and rate refresh.
- API and worker integration against real Prisma, database `ecommerce_test`. Last-unit stock, overlapping refunds, pay versus expiry, expiry restock, and an email left `pending` and then sent. `pnpm test:db:prepare` creates that database, migrates it, and seeds it. It does not touch the `ecommerce` database.
- Nest HTTP e2e with Vitest and Supertest, in `apps/api/tests/e2e/` and `apps/worker/tests/e2e/`. Status codes and a body of `{ code, message }`.
- Web Vitest and React Testing Library, in `apps/web/tests/`. Helpers and light component logic, with accessible queries and user-event.
- Playwright in repo-root `e2e/`. Smoke, plus placing an order, paying successfully, failing and then retrying, refunding, paying from the list, an unknown email, an ambiguous email, Caoimhe's euro order, the converted cable, stacked coupons, and the stock edges. One desktop Chromium worker, ports 3100 and 3101. The worker process is not started. Browser tests do not re-check cron timing.

Refund tests assert that `completedOrdersCount` and `abandonedOrdersCount` stay unchanged. That is the decided rule.

## Commands

- `pnpm test` — domain, web, API, and worker unit tests. No Postgres.
- `pnpm test:integration` — API and worker integration.
- `pnpm test:e2e` — Nest HTTP e2e.
- `pnpm test:e2e:web` — prepare the test database, build the data package, the domain, the API, and the web app, then run Playwright. Install browsers once with `pnpm exec playwright install chromium`.
- `pnpm lint` — `oxlint --type-aware`, after `pnpm build`.

Local setup for the app itself is in [README.md](README.md).

## CI

Three GitHub Actions workflows. Nothing is deployed.

- A push to a branch other than `main` builds, lints, and runs unit tests (`.github/workflows/ci-push.yml`).
- A pull request into `main`, and a direct push to `main` whose commit is not already on a pull request, also run integration, Nest HTTP e2e, and Playwright (`.github/workflows/ci-main.yml`).
- Playwright can be started by hand (`.github/workflows/e2e.yml`).
- There is no path filter.
