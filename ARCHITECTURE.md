# Architecture

This is the production shape a reviewer can follow. The engineering record, including the local process boundaries and the storage invariants, is [docs/architecture.md](docs/architecture.md). The local run can differ from the diagram below. [README.md](README.md) is how to start the local processes.

```mermaid
flowchart LR
  browser[Browser]
  web[Web Next.js]
  access[Access control]
  api[API NestJS]
  domain[Domain]
  worker[Worker NestJS]
  pg[(Postgres)]
  pay[Payment provider]
  rates[FX and tax provider]
  mail[Mail sender]

  browser --> web
  web --> access
  access --> api
  api --> domain
  worker --> domain
  domain --> pg
  api --> pay
  worker --> rates
  worker --> mail
```

The web app can run as more than one instance. It calls the API over HTTP. It has no Prisma client, no domain package, and no mailer. Order list and detail reads are not cached in the web process; each load hits the API. Payment processing checks availability directly with the API, and an open page refreshes payable orders when their deadline passes. Access control sits in front of the all-orders list and the mutation routes. It is not built.

The API can run as more than one instance. It browses, creates an order, records payment, refunds, and reads the list and one order. Create requires an idempotency key. The same email, lines, and coupons return the original order and reserve stock once. The orders list returns 20 rows, newest first. Search and the date range are query params on that read. The API does not expire orders, does not send mail, and does not query FX or VAT. `GET /health` runs `SELECT 1` (200 `{ ok: true }`, 503 `{ ok: false }`). The worker can run as more than one instance. Every minute it expires due unpaid orders and sends confirmation email. A tick takes at most 80 pending rows, then paid orders with no outbox row, out of 100. The claim commits before the send, and another worker skips a row claimed in the last two minutes. A confirmation stops after three failed attempts. It refreshes FX every 30 minutes and VAT once a day, locking each row for that query and write. The worker's `GET /health` is the same `SELECT 1`. A still-running cron of the same method skips the next fire. Pay and expiry compare `expiresAt` to Postgres `now()`.

`packages/domain` owns pricing, coupons, stock, and status transitions. The API and the worker both call it. Postgres stores customers, products, orders, payment attempts, one email-outbox row per order, FX quotes, and VAT rates. The outbox is the queue. There is no Redis.

The payment provider replaces today's success or failure command. The FX and tax provider uses the same source ports as `packages/simulated`. The mail sender uses the mailer port, and the outbox stays. None of those three is built.

A shopper request goes from the browser to the web app, through access control, to the API, into the domain, and then to Postgres. The worker reaches Postgres through the same domain. It calls the FX and tax provider and the mail sender on its own schedule. The API calls the payment provider when the shopper pays.

A successful payment commits on its own. The API then logs `order.paid` with the order id. Nothing listens. The worker later finds that confirmed, paid order in Postgres, so a missed log does not drop the mail. A refund logs `order.refunded` with the order id the same way, after the refund transaction commits. Nothing listens to that log either.

Shopper requests read the stored FX and VAT rows. They do not call the rate provider. A failed refresh keeps the last stored number.

## Implemented locally

Web, API, worker, domain, Postgres, the email outbox, and the FX and VAT rows. Stock changes and the worker sweeps use row locks (`FOR UPDATE SKIP LOCKED`), so more than one API or worker can run. One worker process waits for its own still-running tick. Create, refund, and expiry lock product rows in product-id order. Pay and expiry compare `expiresAt` to Postgres `now()`. The worker commits a confirmation claim before it sends. A second worker skips that row for two minutes. Confirmation email stops after three failed send attempts. An unreadable payload is `failed` on the first claim and is not sent. Each FX or VAT refresh locks that row, queries, then writes. `GET /health` on the API and the worker runs `SELECT 1`. The shop does not cache order reads. The worker listens on 3002 when `PORT` is unset and disconnects Prisma on shutdown.

The API and the worker write JSON logs to stdout. Each API response echoes `X-Request-Id` and logs the method, the path without the query string, the status, the duration, and the error `code` when the body has one. A query of 100ms or more logs its duration and the SQL text, not the bound parameters. Each worker tick logs a summary. `order.paid`, `order.refunded`, and `order-email` are in that same stream. How to read a line is in [README.md](README.md).

## Simulated locally

FX and VAT come from `packages/simulated`: `1 GBP = 1.17 EUR`, inverse `1 / 1.17` at decimal scale 10, GB VAT 20%, IE VAT 23%, or a `429` or a down result. Payment is a success or failure command. A refund is a simulated full refund. The mailer logs `order-email` on each attempt in the worker console (about 30% fail; success includes the order id and recipient).

## Introduce before production

Live FX and tax clients, a real mail sender, a payment provider, access control on the open list and the mutations, and a host. The steps are in [DEPLOYMENT.md](DEPLOYMENT.md).
