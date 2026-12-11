# Desk Supply

Desk Supply is the shop. This repository is its Orders module. Customers and products already exist. A shopper browses in `GBP` or `EUR`, checks out with an existing email, and places an order in that customer's currency. Payment, the confirmation email, exchange rates, and VAT are simulated. There is no login. The all-orders list is open so each status can be exercised locally.

## Stack

| Piece | Choice |
| --- | --- |
| Runtime | Node.js 26, TypeScript, pnpm 9.15.0, Turborepo |
| Shop | Next.js and React, port 3000 |
| API | NestJS, port 3001 |
| Worker | NestJS, port 3002 |
| Database | PostgreSQL 16, Prisma |

## Local setup

One command installs dependencies, starts Postgres, applies migrations, seeds the shop, and starts the web app, the API, and the worker:

```bash
./scripts/up.sh
```

`pnpm stack` runs the same script. It creates `.env` from `.env.example` when `.env` is missing. Running it again overwrites the seeded customers, products, rates, stock, and customer counters. It does not insert or delete orders. Ctrl+C stops the three apps and leaves Postgres running. `pnpm db:down` stops Postgres.

The same steps by hand:

1. Install Node 26, pnpm 9.15.0, and Docker.
2. `pnpm install`
3. Copy `.env.example` to `.env`. The database URL is `postgresql://postgres:postgres@localhost:5432/ecommerce?schema=public`.
4. `pnpm db:up` starts Postgres 16 on port 5432, database `ecommerce`.
5. `pnpm db:migrate`
6. `pnpm db:seed` upserts customers, products, both FX directions, and both VAT rates. It does not insert orders. Running it again overwrites those seeded rows, including stock and the customer counters.
7. `pnpm dev` starts the web app, the API, and the worker.

Open the shop at [http://localhost:3000](http://localhost:3000). The worker expires an unpaid order and sends the confirmation email. Those two behaviors need `pnpm dev`. They do not need the browser to stay open. Which email to use is in [docs/seed-overview.md](docs/seed-overview.md).

## Logs

The API and the worker print JSON to their own stdout. The shop does not. `pnpm dev` and `./scripts/up.sh` show those lines in the terminal for that process.

Each API response sets `X-Request-Id`. A value of 1–128 characters from letters, digits, `.`, `_`, and `-` is kept. Anything else is replaced. The same id is on that request's log line, and on `order.paid` or `order.refunded` when the request commits one.

| Line | When | Fields |
| --- | --- | --- |
| `request` | Every API request | `requestId`, method, path, status, `durationMs`, and `code` when the error body has one. 2xx is info, 4xx is warn, 5xx is error. The path has no query string. |
| `slow query` | A SQL statement takes 100ms or longer | `durationMs`, the SQL text, and `requestId` or the worker job. Bound parameters are not logged. |
| `tick` | Every expiry, email, FX, and VAT run | Job name, `durationMs`, and `error` when the tick stops on one. Expiry and email also include how many orders that pass finished. An empty minute still logs. |
| `order.paid` / `order.refunded` | After that transaction commits | Order id and request id. Nothing listens. Pay still writes no outbox row. |
| `order-email` | Each confirmation attempt | `attempt`, `failed`, or `sent`, with the order id and the recipient. |

## Read next

- [ARCHITECTURE.md](ARCHITECTURE.md) — production diagram, and what is implemented, simulated, or still to introduce
- [DECISIONS.md](DECISIONS.md) — technical decisions and why this stack
- [ASSUMPTIONS.md](ASSUMPTIONS.md) — business assumptions
- [LIMITATIONS.md](LIMITATIONS.md) — known limits of this implementation
- [TESTING.md](TESTING.md) — test layers, what they cover, and how to run them
- [DEPLOYMENT.md](DEPLOYMENT.md) — steps a real production deploy still needs
- [AI_USAGE.md](AI_USAGE.md) — how AI was used
- [docs/seed-overview.md](docs/seed-overview.md) — seeded customers, coupons, and the product rows that exercise a rule
- [docs/catalog-products.md](docs/catalog-products.md) — the full seeded product list
