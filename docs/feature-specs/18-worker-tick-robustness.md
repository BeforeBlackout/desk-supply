# Unit 18: Worker tick robustness

## Goal

A worker tick that hits a thrown mailer, a unique conflict, or an expiry claim that does not expire still finishes the rest of its batch, and it does not retry that same order until the next minute. Overlapping minute crons wait. The process still listens on 3002 and disconnects Prisma on shutdown.

## Design

There is no product UI. The shop, API routes, mailer failure rate, outbox statuses, and rate refresh cadence stay as they are. This unit only changes how the worker runs a tick and how expiry reports a skip.

## Implementation

### Overlap

On `OrderExpiryService.expireDueOrders`, `OrderEmailService.deliverConfirmations`, `RatesRefreshService.refreshFx`, and `RatesRefreshService.refreshVat`, set `{ waitForCompletion: true, timeZone: 'UTC' }` on the existing `@Cron` schedules. A tick that is still running delays the next fire of that same method. Do not add Redis or `@nestjs/locks`.

### Email tick

Keep one transaction per `deliverNextConfirmation(handled)` call, up to 100, stop when the call returns `null`. Unique `P2002` stays a log and `continue`.

A returned `{ ok: false }` from the mailer still commits `pending` and pushes `orderId` onto `handled`, as today.

When the mailer **throws**, the transaction still rolls back (nothing marked `sent`). The domain wraps that throw in a small error that carries `orderId` (for example `ConfirmationSendError`). It lives in `packages/domain`. It does not import Nest. The worker catches that error, logs it, pushes `orderId` onto `handled`, and continues the tick. The next call in this tick must not claim that order. The next minute may.

If the throw is not that error and not `P2002`, log it and stop the remaining email slots for this tick (unknown failure, do not loop blindly).

`OrderEmailService` takes an optional `mailer` argument that defaults to `logMailer`, so the integration test can inject a thrower without changing the live wiring.

### Expiry tick

Change `expireNextDueOrder` to:

```ts
expireNextDueOrder(exceptOrderIds?: string[]): Promise<{ id: string; expired: boolean } | null>
```

`claimDue` skips `exceptOrderIds` the same way confirmation claims skip them. Return `null` only when no due row remains. When a row is claimed but `expire` does not update it, return `{ id, expired: false }` — do not return `null`.

The worker:

- stops only on `null`
- pushes every returned `id` onto the skip list for this tick
- logs an expiry when `expired` is true
- logs a skip when `expired` is false, and continues
- on an unexpected throw, logs and continues to the next slot, after pushing an id only when the error carries one

Update domain and worker callers that still expect `string | null`.

### Process

Keep `NestFactory.create` and HTTP listen. There is still no shopper route. Default `PORT` to `3002` when unset (`process.env.PORT ?? 3002`). Call `enableShutdownHooks()`. On shutdown, disconnect Prisma (`prisma.$disconnect()`), matching `refresh-rates.ts`. Do not add a health controller.

### Rates

Only the overlap flag changes. Do not add per-pair logs, retries, or circuit breakers.

### Docs

- `docs/architecture.md` — a tick waits for the previous run of that cron; a thrown send or a skipped expiry consumes one slot and is not retried until the next minute; the worker default port is 3002 and Prisma disconnects on shutdown.
- `TESTING.md` — domain covers expiry skip vs empty; worker integration covers a thrown mailer not retried in the same tick.
- `DECISIONS.md` — `waitForCompletion` is the overlap rule; SKIP LOCKED remains the multi-instance rule.

## Dependencies

- Unit 6 (worker sweep)
- Unit 11 (domain + worker integration layout)

## Out of scope

- Nest unit tests of the cron classes, and changing worker e2e beyond what existing callers need
- `createApplicationContext`, a health route, and rewriting `DomainModule`
- Rate-refresh logging, in-tick FX/VAT retry, and a circuit breaker
- Moving the mailer out of the claim transaction
- Changing the live `logMailer` 30% failure rule or the `order-email` log lines
- Shop, API payment, refund, and unit 15 (`AI_USAGE.md`)
- `apps/worker/AGENTS.md`

## Decisions

- New planner row 18, not unit 15. Unit 15 stays the AI-usage fill.
- Overlap is `waitForCompletion` on each cron method. Row locks stay for multiple processes.
- A known per-row failure logs and continues. `exceptOrderIds` (and the expiry skip list) enforce one try per order per tick, including after a rolled-back throw.
- The domain exposes `orderId` on a thrown send so the worker can skip without splitting claim and send.
- Expiry returns `{ id, expired }` or `null`, not `id | null`, so a failed expire is not treated as an empty queue.
- HTTP on 3002 stays. Shutdown hooks and Prisma disconnect are in this unit. No readiness endpoint.

## Open questions

- None

## Verify when done

- [x] Email cron, expiry cron, and both rate crons set `waitForCompletion: true` and `timeZone: 'UTC'`
- [x] A mailer throw rolls the transaction back, logs, adds that `orderId` to `handled`, and the same tick does not call `send` again for that order
- [x] A unique conflict still continues the email tick
- [x] `expireNextDueOrder` returns `null` only when nothing is due; a claimed row that does not expire returns `{ expired: false }` and later due orders in that tick still expire
- [x] Existing domain expiry tests use the new return shape
- [x] Worker default listen port is 3002; shutdown disconnects Prisma
- [x] `logMailer` failure rate and `order-email` lines are unchanged
- [x] Architecture, testing, and decisions notes match the rules above
- [x] No TypeScript errors in domain, data, API, or worker
- [x] Responsive layout is N/A
- [x] `pnpm build` passes; domain unit tests and worker integration tests covering this unit pass
