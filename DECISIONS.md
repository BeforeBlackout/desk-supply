# Decisions

Business assumptions are in [ASSUMPTIONS.md](ASSUMPTIONS.md). This file is the technical and architectural choices, and why the stack is what it is.

- The web app, the API, and the worker are separate processes. HTTP, expiry, email, and rate refresh are different workloads, and expiry and mail stay outside the shopper's request.
- Order rules live in `packages/domain`. The apps call those services. They do not reimplement the rules.
- A business failure is `{ ok: false, code, message }`. The controller maps that onto HTTP. The domain does not throw HTTP exceptions.
- Postgres is the durable record. The email outbox is the queue. Redis is not added. A restart keeps the paid order, and the worker retries the confirmation from that row.
- Money is stored as integer minor units. The FX rate is `Decimal(20, 10)` because `1 / 1.17` is not money. Each pricing step rounds half away from zero.
- FX and VAT are stored rows. The worker is the only process that queries them. One attempt per tick. A failure keeps the last number. There is no in-memory cache, in-tick retry, or circuit breaker. The seed is the first snapshot, so a fresh database can already price.
- Payment commits on its own. `order.paid` is an in-process log after that commit. The payment request writes no outbox row. The worker writes and sends the confirmation later, so mail cannot delay or undo a paid order.
- `expiresAt` is ten minutes after creation. Every worker claims due unpaid orders with `FOR UPDATE SKIP LOCKED`, up to 100 per minute. A paid order is not claimed. Pay is refused once `expiresAt` has passed, even before the cron runs. Expiry can land up to a minute late.
- The stock decrement and the order insert share one transaction. The decrement is conditional and runs in product-id order, so two creates cannot both reserve the last unit of a product that disallows selling when out of stock. Refund and expiry restock in that same product-id order.
- `POST /orders` requires `Idempotency-Key`. The same email, lines, and coupon codes return the original order and reserve stock once. A different body is 409 `idempotency_conflict`. The key is optional on the domain request and unique on the order row.
- `GET /orders` returns 20 orders, newest first. `q` matches the order id. `range` is `all`, `30d`, or `6m`, computed from the API clock. The shop appends the next cursor.
- The shop caches those reads in the web process with Next.js `use cache`. A confirmed or refunded order lasts about 2 hours. The list and an order still awaiting payment last about 2 minutes, because the worker can expire an unpaid order without calling the shop. Place, pay, and refund drop that order and the list at once. Catalog, quotes, and customer lookup stay uncached. Redis is still not added.
- The shop checks payment availability with a fresh read on the processing route and again at the deadline on open screens. A conflict or ambiguous payment response invalidates the order and list caches. Retrying an order read does not submit a payment.
- The checkout quote guard is local to the web app. It requires a successful quote for the current email, lines, and ordered coupons; the create contract and server-side repricing are unchanged.
- Pay and expiry keep the injected process clock so tests can move `expiresAt` without sleeping. Hosts that run more than one machine must keep those clocks synced.
- The order `id` is the order number. There is no second sequence.
- `Customer.email` is indexed and not unique, because a duplicate email is a real case and checkout requires exactly one match.
- Assessment `DiscountCoupon` and `PriceList` are related tables, not JSON on the customer or product. A coupon has a cuid and is unique per `(customerId, code)`. A product has one `PriceList` row. `Order.appliedCoupons` stays JSON so the order freezes what was applied.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. Those counters record a successful payment and an unpaid expiry. Refund restocks and sets both statuses to `refunded`. It does not rewrite either counter.
- Tests put the business rules in domain Vitest first. Integration on Postgres covers the races. Nest HTTP e2e covers status mapping. The shop uses React Testing Library for light checks and Playwright for browser flows. CI lints and tests. It does not deploy. The layers and commands are in [TESTING.md](TESTING.md).
- The shop UI is the existing Desk Supply screens. This module wires data into them.
- Shop accessibility is linted with Oxlint's `jsx-a11y` plugin in `apps/web/oxlint.config.ts`. Those rules are errors. ESLint stays out. The other apps do not load that plugin.
- The cart lives in React state inside `CartProvider`. A shell always renders children with an empty GBP cart. A Suspense sibling calls `use(browser())`, then `useLayoutEffect` reads `localStorage` before paint and keeps other tabs in sync through the `storage` event. `cart-storage` is read/write helpers only — not an external store and not `useSyncExternalStore`.

## Why this stack

The assessment asks for Node and TypeScript on the backend and React on the frontend, run locally, with no required cloud. Next.js is the existing shop. NestJS is the API and the worker so both can call the same domain. PostgreSQL 16 and Prisma provide the transactions and the row locks. pnpm workspaces and Turborepo run the packages. class-validator lives in `packages/data` and checks an HTTP body before the domain sees it. The local runtime and CI both use Node 26. The package manager is pnpm 9.15.0.
