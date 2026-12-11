# Code Standards

Order rules stay in `packages/domain`. The data package owns persistence and the class-validator classes. The API and the worker adapt those pieces. The shop stays a UI.

## General

- Keep a module to one job. A controller action, a domain use case, and a repository method do not absorb unrelated work.
- Change the rule where it lives. A shop workaround is not a stand-in for a domain result.
- `packages/domain` owns pricing, coupons, stock, and status transitions. The API, the worker, and the web app call that behavior. They do not reimplement it.
- There is no types package. Shared request and record classes live in `packages/data`.
- Testing follows unit 11: domain Vitest is the main focus (fake ports, exhaustive business rules). API/worker integration uses real Prisma against Postgres database `ecommerce_test`. Nest HTTP e2e uses Vitest + Supertest. Web uses Vitest + React Testing Library (`@testing-library/react`, user-event, jest-dom) for utils and light components, and Playwright for browser checks (smoke in unit 11; fuller flows in unit 12). Do not add separate test suites in `packages/simulated` or `packages/data`. Root `pnpm test` stays fast and must not require Postgres; integration and e2e are separate scripts.

## TypeScript

- Indent with 2 spaces (see root `.editorconfig` and `.prettierrc`). Do not use tabs or 4-space indent in source.
- `strict` stays on in every package. Do not widen it with `any`. Use a named type or a narrow union.
- API, worker, domain, and data are ESM. Relative imports in those packages end in `.js`.
- The web app imports through `@/` and follows the quote and semicolon style already in `apps/web`.
- Unknown input is parsed at the boundary that receives it. The domain receives values that have already been accepted.
- `tsc` emits `dist/` with 4-space indent. Package `build` scripts run `scripts/reindent-dist.mjs` afterward so built output stays on 2 spaces.

## NestJS

- Validate HTTP bodies and query objects with class-validator and Nest's `ValidationPipe` before the action calls the domain.
- Those classes live in `packages/data`: `CreateOrderInput`, `PayOrderInput`, `RefundOrderInput`, `CatalogQuery`, `OrdersQuery`, and `CustomerQuery`.
- A record model such as `OrderModel` is supportive. A repository builds it from a stored row or a domain result, lists each field once, and copies the object in the constructor. It has no class-validator decorators. That is omitted on purpose. The decorators belong on the boundary that still has to refuse a bad request. A row this process already stored or just read does not pass through that pipe.
- A controller maps a validated class into a domain call, then maps the domain result onto HTTP. It does not contain pricing or status rules.
- Business failures are result objects, not thrown domain errors. A result is either `{ ok: true, value }` or `{ ok: false, code, message }`. `code` is a stable string. `message` is the sentence the shop can show. A catalog FX failure is that same result, not a throw.
- On `ok: false`, the controller throws a Nest HTTP exception whose body is `{ code, message }`. A malformed body never reaches the domain. class-validator answers that with 400.
- Map the known failure codes as follows:

| Code | Status | When |
| --- | --- | --- |
| `customer_not_found` | 422 | The email matches no customer |
| `customer_ambiguous` | 422 | The email matches more than one customer |
| `product_not_priced` | 422 | The product has neither currency price |
| `product_not_found` | 404 | The product id is not stored |
| `rates_unavailable` | 503 | No stored VAT rate for the customer's country, or no stored FX quote when a line must be converted. The order has no snapshot yet |
| `fx_quote_not_stored` | 500 | Catalog only. A priced product needs a conversion and that FX quote is not stored. The body is `{ code, message }` and has no product list. Create-order still uses `rates_unavailable` |
| `coupon_invalid` | 422 | A coupon is missing, expired, not this customer's, repeated, or matches no line |
| `insufficient_stock` | 409 | The quantity exceeds stock and the product cannot oversell |
| `payment_not_allowed` | 409 | Pay is not available for this order |
| `refund_not_allowed` | 409 | Refund is not available for this order |
| `order_not_found` | 404 | The order id does not exist |

- The worker calls the same domain use cases and handles the same result objects. It does not import HTTP exceptions into the domain.
- The API and the worker log JSON to stdout through Nest's `ConsoleLogger`. An API line is method, path, status, duration, and `code` when the error body has one. The path has no query string. Request bodies and SQL parameters are not logged. A query at 100ms or slower logs duration and SQL text. Each worker cron logs one tick summary. `order.paid`, `order.refunded`, and `order-email` stay those words. The line table is in the root README.
- Domain code does not import `@e-commerce/data`, Prisma, or Nest. The API and the worker pass plain values in and map persistence at the edge.

## Next.js

- Pages are server components. A component is a client component only when it needs browser state: the cart, search, the drawer, or a form the shopper types into.
- Server code calls the Nest API over HTTP. The web app does not import Prisma, the domain, the simulated rates package, or the mailer.
- One page owns one screen from `docs/ui-context.md`. Shared chrome stays in `apps/web/components/`.
- `apps/web/oxlint.config.ts` turns on Oxlint's `jsx-a11y` plugin. Those rules are errors. `Link` is checked as an anchor and `Image` as an image. `anchor-ambiguous-text` stays off.

## Styling

- Follow `docs/ui-context.md`: Inter, the listed colors, the radius scale, and `Icon`.
- The current screens already use those colors as Tailwind hex classes. Reuse those classes. Do not add a color that is not in the UI context.
- Do not add a component library or a second icon set.

## API routes

- Parse and validate the body before any domain call.
- There is no auth check. The customer is the single row whose email matches. The all-orders list stays open, as the architecture describes.
- Success returns the resource the screen needs: lines, quantities, discount, tax, snapshotted total, both statuses, and the actions that status allows.
- An existing order is read from its snapshot. The handler does not call the rates service again.
- Payment success persists the paid order, returns, and only then logs `order.paid`. That request does not write an email row and does not send mail.

## Data and storage

- Schema changes in `packages/data` are Prisma migrations. `prisma db push` is not the path for new tables.
- Money columns are integers in minor units. The domain rounds half away from zero at each pricing step. Do not store money as a float.
- Customers, products, orders, order lines, payment attempts, and the email outbox are rows. Each customer coupon is a `DiscountCoupon` row. Each product has one `PriceList` row (`gbpMinor` and `eurMinor` nullable). An order stores `customerName` and `customerEmail` at insert. Applied coupons are `OrderAppliedCoupon` rows (`orderId`, `position`, code, percent, category) with no foreign key to `DiscountCoupon`.
- The confirmation payload is a column on the outbox row. There is no blob store.
- Repositories map Prisma rows to and from the data-package model classes. The domain result is mapped at the API or worker edge.
- A stock decrement and the order insert share one transaction. A successful payment commits the status, the attempt, and the completed-count increment in one transaction. That transaction does not write the email outbox.
- `POST /orders` requires `Idempotency-Key`. The same request returns the stored order. `GET /orders` returns 20 orders, newest first.

## File organization

- `apps/web/` — Shop screens and server-side calls to the API
- `apps/api/` — HTTP controllers and the in-process email kick
- `apps/worker/` — Expiry, confirmation email, rate refresh, and `GET /health`
- `packages/simulated/` — In-process FX and VAT stand-ins
- `packages/domain/` — Use cases, ports, and result types
- `packages/data/` — Prisma schema, migrations, supportive record models, class-validator request classes, repositories
- `docs/` — Context and the screen snapshots in `docs/assets/`
- `e2e/` — Playwright browser tests only (smoke in unit 11; fuller flows in unit 12)
- Tests never sit beside source files. Use a `tests/` folder per package or app (`packages/domain/tests/`, `apps/web/tests/`, `apps/api/tests/integration/`, `apps/api/tests/e2e/`, and the same shape under `apps/worker`).

## Testing

- Put order-rule cases in `packages/domain/tests/` first, including idempotent place and the orders page. Integration lives in `apps/*/tests/integration/` and proves transactions, `FOR UPDATE SKIP LOCKED`, and the named races (last-unit stock, overlapping refund, pay vs expiry, expiry restock in product-id order). Nest HTTP e2e lives in `apps/*/tests/e2e/` and proves status codes and `{ code, message }` mapping, including two overlapping requests for the last-unit create, one shared idempotency key, and the double refund, plus the paged list. Web unit tests live in `apps/web/tests/` and cover helpers and light component logic with React Testing Library (accessible queries, `user-event`; no shallow renderers), including the place header and the orders query. Playwright lives only under repo-root `e2e/` (`smoke.spec.ts` plus `orders.spec.ts`, `payment.spec.ts`, `coupons.spec.ts`, `checkout.spec.ts`, and `stock.spec.ts`). Do not duplicate cron or email timing in the browser.
- Refund tests assert that `completedOrdersCount` and `abandonedOrdersCount` stay unchanged. That is the decided rule.
- Test database: same Docker Postgres as local dev, database name `ecommerce_test`. URL is in `.env.test`. `pnpm test:db:prepare` creates that database, migrates, and seeds. Do not truncate or migrate the `ecommerce` database.
- Commands: `pnpm test` runs domain, web, API, and worker unit suites (no Postgres). The API and worker unit configs exclude `tests/integration` and `tests/e2e`. `pnpm lint` is `oxlint --type-aware` from the repo root and runs after `pnpm build`. `pnpm test:integration` and `pnpm test:e2e` need Postgres and `ecommerce_test`. `pnpm test:e2e:web` prepares the test database, builds web and API, and starts them on ports 3100/3101 so they do not collide with `pnpm dev`. Install browsers once with `pnpm exec playwright install chromium`.
- Unit 13 is the GitHub Actions setup, not ad-hoc workflow files in earlier units. Oxlint is the only linter, shared from a root config. The web config also enables `jsx-a11y`. A push to a branch other than `main` runs build, lint, and unit tests. A pull request into `main`, and a direct push to `main`, also run integration, Nest HTTP e2e, and Playwright. A push to `main` whose commit is already attached to a pull request does not run that full gate again. Playwright can also be started by hand. There is no path filter and no deploy.

## Open questions

- None for testing.
