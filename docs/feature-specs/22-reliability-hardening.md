# Unit 22: Reliability hardening

## Goal

Cap confirmation retries with a terminal `failed` status, drop the per-process shop order cache so multi-web instances stay consistent, and use Postgres `now()` for pay and expiry. Keep `order.paid` / `order.refunded` as API logs. Document the intentional outbox discovery lag and that customer email uniqueness stays assessment-shaped for now.

## Design

No product UI change. Order list and detail still look the same; reads are always fresh from the API.

## Implementation

### Confirmation attempt cap

Add `failed` to `EmailStatus`. After three send attempts that do not succeed, set the outbox row to `failed` with `attemptCount` 3 and keep the last error. Do not claim `failed` rows again. A success on attempt 1, 2, or 3 still sets `sent`. The order stays `confirmed` / `paid`.

Domain `recordDelivery` chooses `failed` when `attemptCount + 1 >= 3` on a mailer failure. `ConfirmationDelivery.status` includes `failed`. The worker logs a failed delivery the same way it logs pending and sent.

Update domain Vitest and the worker integration email case: a mailer that always fails reaches `failed` after three delivers and is not claimed again.

### Shop order cache removed

`loadOrder` and `loadOrders` always call the API with `cache: "no-store"`. Remove `"use cache"`, `cacheLife`, `cacheTag`, and `updateTag` for orders. Keep `revalidatePath` on place, pay, and refund so soft navigation refreshes. Delete `order-cache-life.ts` if nothing else needs it. Simplify `order-read-cache.ts` to plain API reads (or fold them into `orders-api.ts`). Update web tests that asserted cache tags and life.

Document: no Redis and no shared order cache, so two web instances cannot disagree on stale order reads.

### Database clock

`Clock.now()` returns `Promise<Date>`. Live API and worker adapters use `SELECT now()` on the same Prisma client or transaction client used for the work. Tests keep an injectable clock that advances in memory. Remove the “synced host clocks” limitation and deployment note; pay and expiry compare `expiresAt` to database time.

### Outbox discovery (unchanged behavior, named)

Payment still writes no outbox row. The worker discovers a confirmed paid order and inserts the pending row on a later minute. Document that this can delay the first send by up to about one minute, and that this is not classic same-txn outbox. Mail still cannot delay or undo payment.

### Logs, not events

API keeps `this.logger.log(\`order.paid …\`)` and `order.refunded`. Reviewer and context docs say **log**, not emit / listener / in-process event bus.

### Customer email uniqueness (docs only)

Do not change the schema. Assessment leaves `email` non-unique. Document that checkout fails closed on zero or many matches, and that a production follow-up would add a unique normalized email (or a deterministic pick) to avoid soft-locks on duplicates. Case-sensitive match stays as today.

### Counters and rates

No change. Refund still does not move `completedOrdersCount` or `abandonedOrdersCount`. Rate refresh stays one attempt per tick with no circuit breaker.

## Dependencies

- Unit 6 (worker email)
- Unit 16 (clock / multi-instance notes this unit revises)
- Unit 17 / 21 (shop cache and outage docs this unit revises)
- Unit 14 (reviewer files)

No new package.

## Out of scope

- Classic same-txn outbox insert on pay
- Dead-letter table, backoff, or manual replay UI
- Redis or shared cache
- Making `Customer.email` unique
- Changing counters on refund
- Unit 20 (order snapshot). Stays specced and unimplemented

## Decisions

- Cap is three attempts, then `failed` (approach 1 from the reliability review). No separate dead-letter queue.
- Discovery-based outbox stays; document the up-to-one-minute first-send lag.
- Keep pay/refund logs; fix wording so they are not framed as an event bus.
- DB `now()` replaces process clocks for authorization and expiry.
- Email uniqueness is documentation only.

## Open questions

- None

## Verify when done

- [x] Three failed sends leave the outbox `failed` with attemptCount 3; a fourth deliver does not claim it
- [x] A success on the second try still reaches `sent`
- [x] Shop order reads do not use `"use cache"` / cache tags
- [x] Live pay and expiry use `SELECT now()` (or equivalent) via the clock port
- [x] Reviewer docs: no uncapped email, no synced-clock multi-instance requirement, no per-process order cache; logs wording; outbox lag; email uniqueness note
- [x] Domain Vitest and affected web/worker tests pass
- [x] No TypeScript errors
- [x] Project build passes
- [x] Responsive at mobile and desktop — N/A (no UI layout change)
