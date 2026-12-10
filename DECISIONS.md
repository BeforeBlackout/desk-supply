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
- The stock decrement and the order insert share one transaction. The decrement is conditional and runs in product-id order, so two creates cannot both reserve the last unit of a product that disallows selling when out of stock.
- The order `id` is the order number. There is no second sequence.
- `Customer.email` is indexed and not unique, because a duplicate email is a real case and checkout requires exactly one match.
- Assessment `DiscountCoupon` and `PriceList` are related tables, not JSON on the customer or product. A coupon has a cuid and is unique per `(customerId, code)`. A product has one `PriceList` row. `Order.appliedCoupons` stays JSON so the order freezes what was applied.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. Those counters record a successful payment and an unpaid expiry. Refund restocks and sets both statuses to `refunded`. It does not rewrite either counter.
- Tests put the business rules in domain Vitest first. Integration on Postgres covers the races. Nest HTTP e2e covers status mapping. The shop uses React Testing Library for light checks and Playwright for browser flows. CI lints and tests. It does not deploy. The layers and commands are in [TESTING.md](TESTING.md).
- The shop UI is the existing Desk Supply screens. This module wires data into them.

## Why this stack

The assessment asks for Node and TypeScript on the backend and React on the frontend, run locally, with no required cloud. Next.js is the existing shop. NestJS is the API and the worker so both can call the same domain. PostgreSQL 16 and Prisma provide the transactions and the row locks. pnpm workspaces and Turborepo run the packages. class-validator lives in `packages/data` and checks an HTTP body before the domain sees it. The local runtime and CI both use Node 26. The package manager is pnpm 9.15.0.
