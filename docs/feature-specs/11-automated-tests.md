# Unit 11: Automated tests

## Goal

Ship the decided test pyramid for the Orders module: exhaustive Vitest coverage of domain business logic (the main focus), Postgres-backed integration tests for persistence and races, Nest HTTP e2e for API/worker wiring and failure mapping, and web Vitest with React Testing Library for utils plus light components, plus a thin Playwright smoke against the real local stack. Update context docs so testing is no longer deferred. Fuller browser flows and CI/CD are later units.

## Design

There is no new shopper UI. Screens stay as they are. This unit adds runners, fixtures, and tests only.

### Layout

Never colocate tests next to source files. Every suite lives under a `tests/` directory (or the dedicated root `e2e/` folder for Playwright).

| Layer | Folder | Runner | Database |
| --- | --- | --- | --- |
| Domain unit | `packages/domain/tests/` | Vitest + fake ports (clock, repos, rates, mailer) | None |
| Web unit | `apps/web/tests/` | Vitest + React Testing Library (`@testing-library/react`, jsdom) | None |
| API integration | `apps/api/tests/integration/` | Vitest + real Prisma repos + domain | `ecommerce_test` |
| Worker integration | `apps/worker/tests/integration/` | Vitest + real Prisma repos + domain | `ecommerce_test` |
| Nest HTTP e2e | `apps/api/tests/e2e/`, `apps/worker/tests/e2e/` | Vitest + Supertest | `ecommerce_test` |
| Playwright smoke | `e2e/` (repo root, dedicated) | Playwright | Real web + API against `ecommerce_test` |

Shared fixtures and helpers for DB-backed suites may live under those `tests/` trees (for example `tests/helpers/`). Playwright config and smoke specs stay in `e2e/`; unit 12 adds more specs there, not under `apps/web`.

Domain is the main focus: cover every business rule and failure code the overview and architecture already state (pricing, FX/VAT snapshot rules, coupons, stock/oversell, quote vs create, pay retry and idempotent success, expiry eligibility, confirmation first-fail-then-send, full refund, catalog convert/omit/missing-quote, actions). Pure helpers (`money.ts`, coupon match, catalog paging) are in scope when they encode those rules.

`packages/simulated` and `packages/data` do not get their own test suites. Adapters are proven by integration; simulated rates are exercised through domain refresh ports or worker integration with controlled sources.

### Test database

Use the same Docker Postgres as local dev, with a separate database name `ecommerce_test`. Do not truncate or migrate the dev `ecommerce` database. Document the test `DATABASE_URL` (env file or script). Migrate before integration/e2e suites. Load a focused fixture set derived from the assessment seed (known customers, products, both FX directions, both VAT rates). Truncate order-related tables between tests; keep reference customers/products/rates stable unless a test needs a dedicated row (then insert it in that test).

### Scripts

- `packages/domain`: add Vitest; `test` runs `packages/domain/tests/`.
- `apps/web`: add Vitest + React Testing Library for `apps/web/tests/`; `test` is unit/component only.
- `apps/api` / `apps/worker`: point Vitest at `tests/` (not `src/**/*.spec.ts`); `test:integration` → `tests/integration/`; `test:e2e` → `tests/e2e/` (Supertest).
- Root: `pnpm test` runs domain + web unit suites without Postgres. `pnpm test:integration` runs API/worker integration. `pnpm test:e2e` runs Nest HTTP e2e. `pnpm test:e2e:web` (or equivalent) runs Playwright from `e2e/` and requires the stack + `ecommerce_test`.

### Playwright smoke (this unit only)

Against live web + API on the test DB: open the shop, open checkout, open one existing order (or list → detail). No place, pay, or refund in the browser here. Those flows are unit 12.

## Implementation

### Domain Vitest

Add Vitest to `packages/domain`. Put every domain test under `packages/domain/tests/`. Do not place `*.test.ts` / `*.spec.ts` beside `src/` files.

Build fakes for every port `createDomain` needs. Drive the clock explicitly for `expiresAt` and expiry claims. Cover at least:

- Money: half-away rounding, percent, FX convert at scale 10
- Catalog: native vs convert, omit unpriced, missing quote fails, search/sort/page/cursor behavior the domain owns
- Quote/create pricing: line convert, quantity, coupon stack order, category match/null category, VAT after discounts, snapshot fields
- Every create failure code: `customer_not_found`, `customer_ambiguous`, `product_not_found`, `product_not_priced`, `rates_unavailable`, `coupon_invalid`, `insufficient_stock`
- Pay failure, pay success, replay success (`newlyPaid` false / no second emit side effect at domain level), pay after expiry not allowed
- Refund allowed / not allowed; counters unchanged on refund
- Expiry path: unpaid due → expired, restock, abandoned count; paid not expired
- Email: queue for confirmed paid with no row; first delivery stays pending; second send; paid order unchanged on send failure
- Rate refresh success and `rate_limited` / `down` keep last stored values

### Integration (API and worker)

Put suites in `apps/api/tests/integration/` and `apps/worker/tests/integration/`. Real Prisma + domain inside transactions where production does. Fake or control clock and mailer; rates come from stored rows (seed/fixtures), not live simulated calls during shopper tests unless the test is the refresh path.

Must include:

- Last-unit stock conflict: two concurrent creates, only one reserves when oversell is false
- Overlapping refunds: one wins, one `refund_not_allowed`, stock restored once
- Pay vs expiry: successful pay wins; expiry claim skips paid
- Sequential paths that can fail: bad coupons, missing VAT/FX when required, pay retry then success, unpaid expiry restock, email pending then sent, refund before outbox skips queue, refund after pending leaves row

Worker tests invoke the same domain sweep entry points the cron uses (or the worker service methods), with a fixed clock — do not sleep for real minutes.

### Nest HTTP e2e

Put suites in `apps/api/tests/e2e/` and `apps/worker/tests/e2e/` (dedicated e2e folders under each app’s `tests/`). Supertest against the real Nest app. Assert status codes and `{ code, message }` bodies for the mapped failures, class-validator 400s for bad bodies, and a thin happy path per important route (catalog, customers email, quote, create, pay, refund, list, detail). Do not re-prove every coupon matrix at the HTTP layer. Replace any Nest default `test/` layout with this `tests/` tree.

### Web Vitest + React Testing Library

Put every web unit/component test under `apps/web/tests/`. Do not colocate next to components.

Pure helpers and parsers: checkout email error helpers, order/action parsing, money/format helpers, cart `localStorage` behavior under jsdom.

Component tests use **React Testing Library** only (not Enzyme, not shallow renderers). Query by role/label/text the shopper sees; drive interactions with `@testing-library/user-event`. Cover light cases where logic lives in the component (coupon list match/remove, action visibility from `actions`). Prefer `screen` queries and accessible names. No full-page screenshot suite and no brittle class-name assertions.

### Playwright smoke (`e2e/`)

Create a dedicated repo-root `e2e/` folder for Playwright (config, smoke specs, and later unit-12 flows). Do not put Playwright specs under `apps/web/tests/` or next to pages. One small suite: shop loads, checkout loads, one order page (or orders list → detail) loads against the real API. Separate script from `pnpm test`. Fail if the stack or test DB is down. Document how to migrate/fixture and start web+API for that script.

### Context docs (this unit)

Replace the deferred testing language:

- `docs/code-standards.md` — testing section: domain Vitest, Postgres `ecommerce_test` integration, Nest HTTP e2e, web Vitest + React Testing Library, Playwright smoke; no separate simulated/data suites; refund counters still open
- `docs/ai-workflow-rules.md` — testing approach is decided; implement units may add tests that match this pyramid; remove “no new test suite”
- `docs/architecture.md` — open questions: testing approach closed; refund counters remain open in overview
- `docs/feature-specs/build-planner.md` — unit 11 description matches this spec; units 12–14 as planned

## Dependencies

- vitest (domain, web; already on api/worker)
- @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, jsdom (web)
- @playwright/test (web smoke)
- Existing: @nestjs/testing, supertest, Prisma, Docker Postgres

## Out of scope

- Fuller Playwright shopper flows (place, pay, refund, list Pay now, email errors) — unit 12
- GitHub Actions, path-filtered jobs, full-run workflow, build, deploy — unit 13
- Assessment README write-up — unit 14
- Separate test suites in `packages/simulated` or `packages/data`
- Inventing refund counter adjustments (still open)
- Restyling the shop
- CI deploy target choice (decide in unit 13)

## Decisions

- Domain Vitest with fake ports is the main testing focus; cover all stated business logic, not smoke-only
- Integration uses real Postgres `ecommerce_test`, focused fixtures, truncate order tables between tests
- Nest HTTP e2e covers status/body mapping; races live in integration
- Required races: last-unit create conflict, overlapping refund, pay-vs-expiry
- Web: Vitest + React Testing Library for utils/light components; Playwright smoke only in this unit
- Tests never sit beside source files; use `tests/` per package/app, and repo-root `e2e/` for Playwright
- Playwright smoke uses the real web + API + test DB
- Root `pnpm test` stays fast (no Postgres); integration and e2e are separate scripts
- No separate simulated/data package suites
- CI/CD is unit 13, not this unit
- Planner grows: 12 Browser e2e flows, 13 CI (GitHub Actions), 14 Assessment write-up

## Open questions

- Unit 13 deploy target (where GitHub Actions deploys) — decide when speccing CI
- Path-filter job matrix details for unit 13 — decide when speccing CI

## Verify when done

- [ ] `packages/domain/tests/` Vitest covers the business rules and failure codes above; `pnpm --filter @e-commerce/domain test` passes
- [ ] API/worker `tests/integration/` passes against `ecommerce_test`, including the three race cases
- [ ] API/worker `tests/e2e/` passes for route mapping and thin happy paths
- [ ] `apps/web/tests/` Vitest + React Testing Library passes for utils and light component cases
- [ ] Repo-root `e2e/` Playwright smoke opens shop, checkout, and one order against the live stack
- [ ] No test files colocated under `src/` or next to components/pages
- [ ] Root `pnpm test` passes without requiring Postgres
- [ ] Context docs no longer say testing is deferred
- [ ] No TypeScript errors; project build still passes
- [ ] Refund tests assert counters unchanged
- [ ] No fuller Playwright place/pay/refund suite (that is unit 12)
- [ ] No GitHub Actions workflow yet (that is unit 13)
