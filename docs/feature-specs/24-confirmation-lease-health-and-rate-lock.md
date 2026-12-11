# Unit 24: Confirmation lease, health, and rate lock

## Goal

The worker commits a confirmation claim before it sends, so a throw counts toward the three attempts and a second worker skips that row for two minutes. One tick still handles at most 100 rows, and at most 80 of those are pending retries. `GET /health` on the API and the worker runs `SELECT 1`. A rate refresh locks the row, queries FX or VAT, then writes the number and `lastOutcome` in that same transaction.

## Design

No product UI. Pay still writes no outbox row. The shop, the payment command, refund, expiry, and the fake mailer's failure rate stay as they are. `EmailStatus` stays `pending` / `sent` / `failed`.

## Implementation

### Claim, then send

Split today's `deliverNextConfirmation` (claim, insert, send, and record inside one transaction) into a claim and a finish. The mailer runs only between them.

`claimNextConfirmation(exceptOrderIds, { allowPending })` does not call the mailer.

1. When `allowPending` is true, claim the oldest `pending` outbox row with `FOR UPDATE SKIP LOCKED`, skipping `exceptOrderIds`, and skipping a row whose `claimedAt` is within the last two minutes (`claimedAt` null, or `claimedAt` earlier than the clock port minus two minutes). Live clock is Postgres `now()` on that transaction.
2. Unreadable payload: `recordConfirmationAttempt` with `status: 'failed'`, the existing unreadable sentence, the attempt count left as it was, `claimedAt` cleared. Return a terminal failure. Do not send.
3. Readable pending row with `attemptCount` already `>= 3`: mark `failed`, clear `claimedAt`, do not send. This is a claim that crashed after the third increment.
4. Otherwise set `claimedAt` to the clock and increment `attemptCount` by 1. Leave `status` as `pending`. Return the order id, the new attempt count, the payload, and `kind: 'pending'` so the worker can send.
5. When no pending row is claimed, or `allowPending` is false, claim the oldest confirmed paid order with no outbox row (`FOR UPDATE OF o SKIP LOCKED`). Insert the row with `status: 'pending'`, `attemptCount: 1`, `claimedAt` set, and the usual snapshot payload. Return `kind: 'discovery'`. A unique conflict still rolls that transaction back. The worker logs and continues, as it does today.
6. Nothing to claim returns null.

`finishConfirmation` records the mailer result and does not send. It does not increment `attemptCount` again. Success sets `sent`, `sentAt`, and clears `claimedAt`. A failure with `attemptCount >= 3` sets `failed` and clears `claimedAt`. A failure below that sets `pending`, stores `lastError`, and clears `claimedAt` so the next minute can claim it. A thrown mailer is a failure result with the error message, not a rollback of the claim.

Migration: nullable `EmailOutbox.claimedAt`. No new status, no new index.

The worker loop, still `waitForCompletion`, batch 100:

- Count pending claims separately, cap 80.
- While the tick is under 100, open a transaction and claim with `allowPending: pendingTaken < 80`.
- Terminal failure (unreadable, or attempt already spent): push the order id onto `handled`, count it toward 80 if `kind` is `pending`, and do not send.
- Otherwise commit has already returned. Call the mailer outside any transaction. Then open a second transaction and `finishConfirmation`. Push the id onto `handled` either way.
- A thrown mailer is caught, finished as a failure, and the tick continues. It is not retried until the next minute (`handled`).
- `allowPending: true` and a null claim means the queue is empty. Stop. Do not fill the rest of the 100 with more pending rows after the 80 cap. If discoveries are also empty, stop even if pending rows remain.

A crash after the sender accepts the message and before `finishConfirmation` commits can still deliver twice. The attempt is already counted, and another worker sends only after the two-minute lease. A real sender's idempotency key stays a deployment step.

Pay, `order.paid`, and refund-before-queue stay. A refund before the claim still leaves no outbox row. A row that already exists is still sent.

### Health

`GET /health` on the API and on the worker. Each app has its own controller. No `@nestjs/terminus` and no shared package.

The handler runs `SELECT 1` through the app's Prisma client. Success is HTTP 200 `{ ok: true }`. A thrown query is HTTP 503 `{ ok: false }`. No auth. This is not a shopper route. `GET /` on the worker stays 404.

### Rate row lock

`refreshFx` and `refreshVat` keep their loops (both pairs, then both countries). Each pair and each country runs in its own transaction. Do not hold one transaction across both FX pairs or both VAT countries.

Inside that transaction, in order: `SELECT … FOR UPDATE` on that FX or VAT row, call the existing source port, then `recordSuccess` or `recordFailure`. The live adapter is `prisma.$transaction` with the tx-bound rates store and the tx clock. Tests pass an isolate that runs the body immediately. The fake store records that `lock` ran before `quote` / `rate`.

`429` and `down` still record the failure and keep the last number. The loop continues to the next pair or country. A throw rolls that pair or country back, writes nothing for it, and stops the rest of that refresh, matching today. Two workers serialize on the row, so `lastOutcome` is the outcome of the transaction that wrote it.

### Docs (on implement)

- `LIMITATIONS.md` — Pay still writes no outbox row, and the first attempt can still wait about a minute. Replace the send-inside-the-transaction sentence with the claim lease, the 80 pending cap, and the remaining crash-after-accept duplicate. Remove the "no health check" bullet. Remove the `lastOutcome` race bullet. State that a refresh holds the row lock across the provider call, and a second worker waits.
- `DECISIONS.md` — Claim commits before send. `claimedAt` lease is two minutes. A tick takes at most 80 pending rows, then discoveries. Health is `SELECT 1` on both processes. Rate refresh locks, then queries, then writes.
- `docs/architecture.md` and root `ARCHITECTURE.md` — Same behavior: worker email path, health, and the rate refresh transaction. The worker is still the only process that writes the outbox.
- `TESTING.md` — The cases below.
- `AI_USAGE.md` — Analysis → Limitations already records this pass. On implement, add that unit 24 is implemented. Do not rewrite the considered-options list.

## Dependencies

- Unit 6 (worker email)
- Unit 18 (tick continue, `ConfirmationSendError`)
- Unit 22 (three attempts, then `failed`)
- Unit 23 (unreadable payload is `failed` on the claim, not a mailer try)

No new package.

## Out of scope

- Writing the outbox row from the payment transaction
- A `sending` status, a dead-letter table, or a manual replay
- Mailer idempotency keys (real sender, `DEPLOYMENT.md`)
- Shortening the minute cron or `NOTIFY` on pay
- Login, partial refund, unique customer email, product image storage, real providers
- Showing email status on the shop
- Raising the expiry batch or the cron frequency
- `@nestjs/terminus`, metrics, or tracing
- Port splits and splitting `order-services.ts`

## Decisions

- Pay still writes no outbox row. The order row stays the signal the worker discovers. An insert inside the payment transaction would still wait for the minute cron to send, and a refund before the worker runs would start a confirmation the discovery path skips.
- The claim commits first, with `claimedAt` and the incremented attempt count. The mailer runs after that commit. Finish clears `claimedAt`. A throw is a failed attempt, not a rolled-back insert.
- The lease is two minutes. A second worker skips the row until then. No new email status.
- A tick claims at most 80 pending rows, then uses the remaining slots for paid orders with no outbox row. It does not go back and fill those slots with more pending rows.
- Health is `GET /health` and `SELECT 1` on the API and the worker. No new package.
- Each FX pair and each VAT country is its own transaction: lock, query, write. `lastOutcome` matches that write.

## Open questions

- None

## Verify when done

- [x] Claim does not call the mailer. It sets `claimedAt` and increments `attemptCount` for a readable pending row, and inserts a discovery row already at attempt 1 with `claimedAt` set
- [x] A second claim while `claimedAt` is inside two minutes skips that row. After the clock moves two minutes, the row can be claimed and the attempt count increases again
- [x] Unreadable payload is `failed` on the claim, attempt count unchanged, mailer not called
- [x] A mailer failure or throw finishes `pending` until attempt 3, then `failed`, with `claimedAt` cleared. The claim row is still there after a throw
- [x] `allowPending: false` does not take a pending row; it can still claim a paid order with no outbox row
- [x] Worker tick stops at 80 pending claims even when more pending rows exist, and can still claim a discovery in the same tick
- [x] `GET /health` is 200 `{ ok: true }` on the API and the worker. A thrown `SELECT 1` is 503 `{ ok: false }`. Worker `GET /` stays 404
- [x] A rate refresh calls lock before the source, inside one transaction per pair or country. A `429` or `down` still keeps the last number. A throw writes nothing for that pair
- [x] Domain Vitest, worker integration for the thrown mailer, API HTTP e2e for health, `pnpm build`, and type-aware lint pass
- [x] No TypeScript errors
- [x] No console errors
- [x] Responsive at mobile and desktop — N/A
- [x] Project build passes
