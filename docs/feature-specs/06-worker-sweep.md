# Unit 06: Worker sweep

## Goal

The worker queues one confirmation for each confirmed, paid order that has no email-outbox row, then delivers it. The same pass that inserts the row makes the first delivery try, which fails and stays `pending`. The next minute sends that row and logs `order-email`. A later pass leaves it `sent`. The payment response returns after the payment transaction commits. Unpaid expiry is unchanged.

## Design

There is no email screen. The order page does not show delivery status. The log line is the only delivery trace.

`POST /orders/:id/payments` stays the unit 5 contract. A success commits the paid order, returns `201`, and then emits `order.paid` with `{ orderId }`. No listener is registered. The handler does not insert an outbox row and does not call a mailer. A failure outcome still writes no row and emits nothing. A second success on an already paid order returns that order and does not emit again.

The worker is a separate process, so it cannot hear that event. It finds the work in Postgres. A restart after payment still has the paid order, and a later pass queues the confirmation.

The stored payload is the order snapshot. It uses the stored names and totals. It does not re-read FX or VAT.

```json
{
  "orderId": "clx...",
  "customerEmail": "ada@example.com",
  "customerName": "GB shopper",
  "currency": "GBP",
  "deliveryCountry": "GB",
  "discountTotalMinor": 320,
  "vatTotalMinor": 2496,
  "totalPayableMinor": 14976,
  "lines": [
    { "productName": "Compact keyboard", "quantity": 2, "lineTotalMinor": 11520 },
    { "productName": "Laptop stand", "quantity": 1, "lineTotalMinor": 3456 }
  ]
}
```

Lines follow `position`. `productName` is the stored line name. Those two line totals are the keyboard-and-stand order from unit 4: keyboard net 9600 with VAT 1920, stand net 3200 less `FURN10` (320) with VAT 576.

## Implementation

### Domain

Add `deliverNextConfirmation(exceptOrderIds)` on the domain services, beside `expireNextDueOrder()`. `exceptOrderIds` is the orders this tick already handled. It returns `{ orderId, status: "pending" | "sent" }` or `null` when there is nothing to do. It reads the stored order and its lines. It does not reprice.

`Mailer` is an optional port, the same way the rate sources are optional. Only the worker passes it. The API's `createDomain` call stays without a mailer.

```ts
send(input: {
  orderId: string;
  attemptCount: number;
  payload: ConfirmationPayload;
}): Promise<{ ok: true } | { ok: false; message: string }>;
```

The use case calls the mailer inside the same database transaction that holds the row lock. A returned failure is committed. A throw rolls that transaction back, so a crash cannot mark the row `sent`.

### Who is claimed

Each call claims one row, in this order:

1. The oldest `pending` outbox row (`createdAt`, then `id`), `FOR UPDATE SKIP LOCKED`.
2. When no pending row is waiting, the oldest confirmed, paid order that has no outbox row (`Order.createdAt`, then `id`), locking that order with `FOR UPDATE SKIP LOCKED`.

Pending rows come first so a retry is not stuck behind new paid orders. The unique `orderId` on `EmailOutbox` is the backstop. A second insert that loses the unique constraint rolls that transaction back. The cron moves on to the next slot. One order produces one row.

An order that is `awaiting_payment`, `expired`, or anything other than `confirmed` and `paid` gets no row. A `sent` row is not claimed.

### First try, then send

The fake mailer lives in the worker, next to the cron. It is not part of `packages/simulated`. That package stays FX and VAT.

The domain passes the row's current `attemptCount` and the snapshot. The fake mailer applies one rule:

- `attemptCount` is `0`: return `{ ok: false, message: "The confirmation email could not be sent." }`. Do not log `order-email`.
- `attemptCount` is `1` or more: log a line that contains `order-email` and that order id, and not the payload JSON. Return `{ ok: true }`.

The domain records the result. It does not decide to fail the first try itself. A later real mailer replaces this fake and does not fail the first try on purpose.

On failure the row stays `pending`, `attemptCount` increases by 1, `lastError` is that message, and `sentAt` stays null. The insert of a new row and this failed try commit together. After that pass the new row has `attemptCount` 1.

On success the row becomes `sent`, `attemptCount` increases by 1, `sentAt` is the domain clock, and `lastError` is null. A row that failed once then succeeds has `attemptCount` 2.

There is no `EMAIL` variable, no attempt cap, and no status beyond `pending` and `sent`. One try per row per pass. The next minute is the retry. A thrown mailer is not the simulated failure. The simulated failure is the returned message, and it commits.

### Worker cron

A new provider runs its own cron, `* * * * *` in UTC, separate from `OrderExpiryService`. It does not run on boot. Each tick calls `deliverNextConfirmation(exceptOrderIds)` up to 100 times and stops when a call returns `null`. `exceptOrderIds` is the ids that tick has already handled, so a row that just failed is not claimed again until the next minute. Each call is its own transaction. A mail failure does not roll back expiry, and an expiry does not roll back a confirmation.

The `order-email` line is written only by the fake mailer, and only on success. The worker log for a pending result does not contain `order-email`.

Sending does not change order status, payment status, stock, `completedOrdersCount`, or `abandonedOrdersCount`.

### Expiry

`expireDueOrders` stays as it is: due unpaid orders, `FOR UPDATE SKIP LOCKED`, payment `expired`, restock, `abandonedOrdersCount`, skip a paid order, up to 100. This unit does not edit that path.

### Schema

`EmailOutbox` already has `payload`, `status`, `attemptCount`, `lastError`, and `sentAt`. This unit adds no migration and no new status.

## Dependencies

- Unit 5, which leaves a confirmed, paid order and emits `order.paid` after commit without an outbox row
- The email-outbox table from unit 1
- No new package

## Out of scope

- A listener on `order.paid`, and any insert from `POST /orders/:id/payments`
- The shop, the orders list, and the order screen
- SMTP, `@nestjs/mail`, and an `EMAIL` failure switch
- A third email status, an attempt cap, and discarding a pending row
- Cancelling a confirmation when a later refund exists
- Changing unpaid expiry, stock, or customer counters
- `packages/simulated`
- Automated tests, CORS, and the existing web type error

## Decisions

- The worker writes the row from the paid order. The payment handler stays the unit 5 contract, so the HTTP response is not held for the insert or the send. `order.paid` stays a log because the worker process cannot hear it.
- The first delivery try fails and the second succeeds, with no environment switch. That rule lives in the fake mailer, keyed by `attemptCount`, so a real sender does not inherit it. The failed try commits. Rolling it back would make every later pass look like a first try.
- The payload is the stored snapshot listed above. The success log is `order-email` and the order id.
- Delivery is a second minute cron. Pending rows are claimed before new paid orders, up to 100, one transaction each, `FOR UPDATE SKIP LOCKED`. `sent` is written only after the mailer returns success.
- A failed send stays `pending` with no cap. `EmailStatus` remains `pending` or `sent`.
- When this unit ships, update `docs/architecture.md`: the worker queues and sends the confirmation on its own minute cron; the payment request still only emits `order.paid`; email is not part of the expiry transaction.

## Open questions

- None

## Verify when done

Re-seed before the stock and counter checks. `pnpm db:seed` restores stock, FX, VAT, and both customer counters. It does not delete orders. Place a new order for each check. The create body is `ada@example.com`, keyboard quantity 2, stand quantity 1, and `FURN10`. After create, keyboard stock is 8, stand stock is 9, and the payable total is 14976. Leave the worker running. Passes fall on the minute.

- [x] `POST /orders/:id/payments` with `{ "outcome": "success" }` returns 201 with `confirmed` / `paid` before this order has an outbox row. The API log contains `order.paid` and that order id. The API log does not contain `order-email`. Stock stays 8 and 9. `completedOrdersCount` for `ada@example.com` is 1. `abandonedOrdersCount` stays 0.
- [x] After the next worker minute, that order has one outbox row: `pending`, `attemptCount` 1, `lastError` `The confirmation email could not be sent.`, `sentAt` null, and the payload above (line totals 11520 and 3456). The worker log for that pass does not contain `order-email`. The order is still `confirmed` / `paid`. Stock and both counters are unchanged.
- [x] After the following minute, that row is `sent`, `attemptCount` 2, `lastError` null, and `sentAt` is set. The worker log contains `order-email` and that order id, once. Statuses, stock, and both counters are unchanged.
- [x] The minute after that does not log `order-email` for that order again. The row stays `sent` with `attemptCount` 2. A second success on the same order returns 201 and does not add a second outbox row or a second `order.paid` log.
- [x] A new unpaid order, including one whose payment is `failed`, has no outbox row after a worker minute. A due unpaid order still expires on the expiry cron: payment `expired`, stock restored, `abandonedOrdersCount` increased by 1, and no outbox row. A paid order is not expired.
- [x] Two paid orders each get their own row. The first order's sent row is unchanged while the second is still `pending`.
- [x] `apps/api` does not call `deliverNextConfirmation` and does not import the log mailer. `packages/simulated` is unchanged. No migration is added.
- [x] No new test file or test script
- [x] No TypeScript errors in `@e-commerce/domain`, `@e-commerce/data`, `apps/api`, or `apps/worker`
- [x] Responsive layout is N/A
- [x] `pnpm build` passes for `@e-commerce/data`, `@e-commerce/domain`, the API, and the worker. The web app is untouched
- [x] `docs/architecture.md` matches the decisions above
