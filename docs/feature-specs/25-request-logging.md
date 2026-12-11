# Unit 25: Request logging

## Goal

The API and the worker write JSON logs to stdout so a bad request, a failed tick, and a slow query can be found in the process output. Each API response echoes `X-Request-Id`. The shop is unchanged.

## Design

No product UI. No new log library, no tracing service, and no collector process. Nest's `ConsoleLogger` prints JSON (`log`, `warn`, `error`, `fatal`).

## Implementation

### API request line

Middleware on every API request:

- Accept an incoming `X-Request-Id` when it is 1–128 characters from `[A-Za-z0-9._-]`. Otherwise generate an id. Echo the id on the response.
- Store it on an `AsyncLocalStorage` for the rest of that request.
- After the response finishes, log one line: `requestId`, method, path, status, `durationMs`. Success is info. 4xx is warn. 5xx is error.
- The path has no query string. `GET /customers?email=` does not print the email.
- When the error body has a string `code`, include that code. Do not log the request body, the query string, or class-validator's message list.

`order.paid` and `order.refunded` stay logs after the transaction commits, with the order id and the request id. Nothing listens. Pay still writes no outbox row.

### Slow queries

The shared Prisma client emits query events. A query at or above 100ms logs `durationMs` and the SQL text. Bound parameters are not logged. The line includes `requestId` on the API, or the worker job name, when that work is in progress. Seed and tests do not register a handler, so they stay quiet.

### Worker ticks

Expiry, confirmation email, FX, and VAT each log one `tick` line every run: job name, `durationMs`, and `error` when that tick stops on an error or throws. Expiry and email also include how many orders that pass finished. FX and VAT do not return a count, so those lines have no row count. An empty minute still logs.

Keep the existing per-order lines. They become JSON fields and keep the same words: `order-email` (attempt, failed, or sent, with order id and recipient), expiry, and confirmation. A failed refresh still throws after the tick line.

## Dependencies

- Units 5 and 6 (the `order.paid` and `order-email` lines this unit keeps)
- Unit 14 (reviewer pages that describe logs)

No new package.

## Out of scope

- Shop / Next.js logs
- NestJS Observe, OpenTelemetry, metrics, or a tracing product
- `GET /health`, confirmation claim leases, and rate-row locks (unit 24)
- Logging request bodies or SQL parameters
- Changing payment, refund, expiry, or email behavior

## Decisions

- Stdout JSON on the API and the worker is the observability. It is documented in the README, the architecture, and the decisions. It is not a limitation and not a deployment step.
- Every API request is logged. 4xx is warn, 5xx is error.
- Slow means 100ms or more, SQL text only.
- Every worker tick logs a summary, including an empty minute.
- A well-formed incoming `X-Request-Id` is echoed. Anything else is replaced.

## Open questions

- None

## Verify when done

- [x] A well-formed `X-Request-Id` is echoed. A missing or invalid one is replaced, and the bad value is not echoed.
- [x] Access log level is info under 400, warn from 400, error from 500. The path drops the query string. A string `code` on the error body is kept.
- [x] A query under 100ms is ignored. A query at 100ms yields duration and SQL text, and not the bound parameters.
- [x] A worker tick summary has the job and duration. Expiry and email include a handled count. FX and VAT do not. An error string is included only when set.
- [x] `pnpm --filter @e-commerce/data build`, API unit tests, worker unit tests, and `pnpm build` pass
- [x] Docs name these JSON logs. `LIMITATIONS.md` and `DEPLOYMENT.md` do not list them as missing.
