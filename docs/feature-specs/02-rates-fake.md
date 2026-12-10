# Unit 02: Rates fake

## Goal

FX and VAT are in-process simulations. The worker stores their results in Postgres, and a failed refresh keeps the last good numbers. After migrate and seed, both FX directions and both VAT rates are already present. One refresh command shows a success and a recorded failure without waiting for the clock.

## Design

No product UI. Browse and checkout do not call these services. They will read the stored rows in a later unit.

## Implementation

### Simulated services

Add `packages/simulated` (`@e-commerce/simulated`). It has no Nest, no Prisma, no HTTP server, and no import from `@e-commerce/domain` or `@e-commerce/data`.

Two functions, each reading its mode at call time:

- `quoteFx({ base, quote, mode? })`
- `vatRate({ country, mode? })`

When `mode` is omitted, FX reads `RATES_FX` and VAT reads `RATES_VAT`. A missing variable means `ok`. `ok`, `429`, and `down` are the only modes. Any other value throws before the wait starts, and nothing is written.

Success values are fixed strings and integers, not binary floats:

| Call | Result |
| --- | --- |
| GBP → EUR | `1.1700000000` |
| EUR → GBP | `0.8547008547` (`1 / 1.17` at decimal scale 10, half away from zero) |
| GB | `20` |
| IE | `23` |

Both functions are async. Each call waits 200ms (`SIMULATED_CALL_MS`), then resolves. That wait is the simulated round trip. A success result carries the pair or the country and that value. A `429` result has reason `rate_limited`. A `down` result has reason `down`. A down call still resolves after the same 200ms, so the worker can record it and finish the tick. The functions do not retry and do not open a socket.

`pnpm --filter @e-commerce/simulated demo` passes `mode` itself and prints both FX successes, both FX failures, and both VAT percents. It does not read the database.

### Stored rates

Add one Prisma migration under `packages/data`. Do not use `prisma db push`.

`RateRefreshOutcome`: `ok`, `rate_limited`, `down`.

`FxQuote`

- `id` string, primary key. Seed ids are `fx-gbp-eur` and `fx-eur-gbp`.
- `base` and `quote`, both `OrderCurrency`
- `rate` `Decimal(20, 10)`
- `fetchedAt` timestamp. Set only when a query succeeds.
- `lastAttemptAt` timestamp
- `lastOutcome` `RateRefreshOutcome`
- `lastError` nullable string

Unique `(base, quote)`.

`VatRate`

- `country` `DeliveryCountry`, primary key
- `vatRatePercent` int
- `fetchedAt`, `lastAttemptAt`, `lastOutcome`, `lastError` as on `FxQuote`

Add `FxQuoteModel` and `VatRateModel` under `packages/data/src/models/`, and export them. `rate` is the decimal's canonical string. No class-validator decorators.

Extend `packages/data/prisma/seed.ts` so it upserts the four rows below and does not insert orders. Re-running the seed restores these numbers, `lastOutcome` `ok`, and `lastError` null.

| id or country | value |
| --- | --- |
| `fx-gbp-eur` | GBP → EUR `1.1700000000` |
| `fx-eur-gbp` | EUR → GBP `0.8547008547` |
| GB | `20` |
| IE | `23` |

### Refresh

`packages/domain` owns the refresh rule. The worker and the repository do not decide what a failure does.

Ports:

- an FX source and a VAT source, matching the simulated results
- an FX store and a VAT store
- a clock

`refreshFx` awaits GBP → EUR, then EUR → GBP. `refreshVat` awaits GB, then IE. The domain source ports return Promises. Each request is one attempt. The next scheduled run is the retry.

On success, store the returned number, set `fetchedAt` and `lastAttemptAt` from the clock, set `lastOutcome` to `ok`, and clear `lastError`.

On `rate_limited` or `down`, leave `rate` or `vatRatePercent` and `fetchedAt` as they are. Set `lastAttemptAt`, set `lastOutcome` to that reason, and set `lastError` to `The FX service returned 429.`, `The FX service was down.`, `The VAT service returned 429.`, or `The VAT service was down.`

The data-package repository implements the stores with Prisma. A failure update must not write the numeric column or `fetchedAt`. Domain code does not import Prisma.

### Worker schedule

Register `@nestjs/schedule` in `apps/worker`. While that process is up:

- FX runs every 30 minutes (`*/30 * * * *`, UTC)
- VAT runs once a day at 00:00 UTC (`0 0 * * *`)

The worker does not refresh on boot. It passes `RATES_FX` and `RATES_VAT` through by omitting `mode`. Wire only the worker with the simulated sources. The API does not receive them.

Add a `refresh-rates` script on the worker that runs both refreshes once and exits. Verify with `dotenv -e .env` so `DATABASE_URL` is set. Prefix `RATES_FX` or `RATES_VAT` on that command to record a failure.

## Dependencies

- Unit 1 database, migration runner, and seed
- `@nestjs/schedule` on the worker
- `tsx` as a dev dependency of `@e-commerce/simulated`, for the demo script

## Out of scope

- An `apps/rates` process, an HTTP client, port 3003, or any network call
- Catalog pricing, checkout, and copying a rate onto an order
- An in-memory cache, a retry inside one tick, and a circuit breaker
- Unpaid expiry and the email sweep
- Automated tests
- Any change to `apps/web`

## Decisions

- `packages/simulated` is the local stand-in. A live provider would be another package behind the same source ports.
- The Postgres rows are the cache. Browse and checkout will read them. They will not query the simulated services on the shopper's request.
- FX and VAT fail separately because `RATES_FX` and `RATES_VAT` are different settings. Both FX directions share `RATES_FX`.
- One attempt per tick. The following tick is the retry. A failure keeps the last good number so a blip does not blank prices.
- The seed is the first snapshot. A fresh database can be read before the worker has completed a refresh.
- The inverse rate is stored, not computed at read time, so scale-10 rounding happens once.
- No claim lock on these rows. Success writes the same deterministic numbers. A failure update does not clear them. Two workers can disagree on `lastOutcome` for one moment.
- The API is not wired to the simulated sources. Only the worker queries them.
- Each simulated call returns a Promise and waits 200ms before resolving, including `429` and `down`. The delay is the stand-in for a request that has been sent and has not come back yet. A down call still resolves so the tick can record the failure.

## Open questions

- None

## Verify when done

- [x] `pnpm --filter @e-commerce/simulated demo` prints `1.1700000000`, `0.8547008547`, reasons `rate_limited` and `down`, and VAT `20` and `23`
- [x] One `quoteFx` call takes at least 200ms before it resolves, for `ok`, `429`, and `down`
- [x] The migration applies, and the seed upserts `fx-gbp-eur`, `fx-eur-gbp`, GB `20`, and IE `23`
- [x] `dotenv -e .env -- pnpm --filter worker refresh-rates` leaves those numbers, sets `lastOutcome` to `ok`, and moves `lastAttemptAt`
- [x] `RATES_FX=429` on that command keeps both FX numbers and `fetchedAt`, and sets `lastOutcome` to `rate_limited`
- [x] `RATES_VAT=down` on that command keeps `20` and `23` and `fetchedAt`, and sets `lastOutcome` to `down`
- [x] Re-running the seed restores `ok` and clears `lastError` without duplicating rows
- [x] An unknown `RATES_FX` value throws and writes nothing
- [x] `pnpm build` passes for `@e-commerce/simulated`, `@e-commerce/domain`, `@e-commerce/data`, the API, and the worker. `apps/web` still fails on the existing `onKeyDown` type error in `components/orders-screen.tsx`, which this unit does not change
- [x] No TypeScript errors in `@e-commerce/simulated`, `@e-commerce/domain`, `@e-commerce/data`, or the worker
- [x] Responsive layout is N/A
