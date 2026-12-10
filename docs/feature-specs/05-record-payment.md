# Unit 05: Record payment

## Goal

`POST /orders/:id/payments` records one simulated payment on an existing order. A failure leaves the order payable and keeps the reserved stock. A success, while `expiresAt` is still ahead, confirms the order, sets payment to `paid`, increments that customer's `completedOrdersCount` by 1, and returns. After that commit the API emits `order.paid` with the order id. No email row is written and nothing sends mail.

## Design

The order screen already posts `success` or `failure` to this route. This unit does not add a screen and does not change `apps/web`. There is no email status on the page.

The body is the outcome only:

```json
{ "outcome": "success" }
```

`outcome` is `success` or `failure`. A recorded failure and a recorded success both return `201` and the stored order. The payment result is the body's `paymentStatus`, not the HTTP status.

A success body uses the unit 4 snapshot. Statuses and `actions` change. Lines, coupons, rates, and totals stay the stored numbers. `actions` is empty.

```json
{
  "id": "clx...",
  "customerEmail": "ada@example.com",
  "customerName": "GB shopper",
  "status": "confirmed",
  "paymentStatus": "paid",
  "currency": "GBP",
  "deliveryCountry": "GB",
  "fxRate": null,
  "vatRatePercent": 20,
  "coupons": [
    {
      "code": "FURN10",
      "discountPercentage": 10,
      "category": "furniture"
    }
  ],
  "discountTotalMinor": 320,
  "vatTotalMinor": 2496,
  "totalPayableMinor": 14976,
  "createdAt": "2026-12-09T13:21:00.000Z",
  "expiresAt": "2026-12-09T13:31:00.000Z",
  "lines": [],
  "actions": []
}
```

`lines` in that sample stands in for the same two lines unit 4 stored. A failure on that same order returns `status` `awaiting_payment`, `paymentStatus` `failed`, and `actions` `["pay"]`. `createdAt` and `expiresAt` are unchanged by either outcome.

## Implementation

The pay route already exists. Keep `POST /orders/:id/payments`. Do not add a second pay route. Where the code already matches this contract, leave it.

### Request

`PayOrderInput` in `packages/data` is the class-validator class for this body.

- `outcome` is required and is `success` or `failure`.
- Any other outcome, a missing outcome, or an extra key such as `currency` is 400 and does not reach the domain. That 400 body stays the class-validator response.

The global `ValidationPipe` already uses `whitelist`, `forbidNonWhitelisted`, and `transform`.

Set `@HttpCode(201)` on the action. Nest's POST default is already 201. The decorator keeps that status for both a recorded failure and a recorded success.

### Transaction

The API opens one Prisma transaction and builds the order ports from that transaction client. `createDomain` receives those ports, plus the clock. The domain service is `payOrder`. It returns `{ ok: true, value }` or `{ ok: false, code, message }`. It does not throw for a business failure, and it does not import Prisma, Nest, or `@e-commerce/data`.

The handler does not call `payOrder` on the process-wide domain. The worker does not call `payOrder`.

When the result is `ok: false`, the API throws inside the transaction callback so Postgres rolls back, then catches that signal and responds with `{ code, message }`. A thrown business failure must not become an unhandled 500.

The clock is `() => new Date()`. `now` is that instant. Pay is allowed only when the order is `awaiting_payment`, payment is `pending` or `failed`, and `expiresAt` is still ahead of `now`. The conditional update is the authority. A pre-check that passes and an update that matches zero rows is still `payment_not_allowed`.

### Failure

`outcome` `failure` sets payment to `failed` and leaves the order `awaiting_payment`. It appends one payment attempt with outcome `failure`. It does not change stock, `completedOrdersCount`, or `abandonedOrdersCount`. It does not emit `order.paid`. The returned order has `actions` `["pay"]`. Another attempt is allowed until `expiresAt`.

Each attempt is its own row. Two failures are two rows.

### Success

`outcome` `success` sets the order to `confirmed` and payment to `paid`, appends one payment attempt with outcome `success`, and increments that order's customer `completedOrdersCount` by 1. Those writes commit together. Stock is unchanged. `abandonedOrdersCount` is unchanged. Lines, coupons, `fxRate`, VAT, and the minor-unit totals stay the snapshot from create. The returned order has `actions` `[]`.

A later success on an order that is already `confirmed` and `paid` returns that stored order with `201`. It does not add another attempt, does not increment the completed count again, and does not emit `order.paid` again. The order id is the key for that replay. Two overlapping successes still commit one attempt and one increment. The request that loses the update reads the paid order and returns it the same way.

### After commit

The HTTP response returns after the transaction commits. Only then, and only when this request is the one that set payment to `paid`, the API emits `order.paid` with `{ orderId }` on the in-process emitter and logs that emission with the order id. A replay of an order that is already paid emits nothing. No listener is registered. No email-outbox row is written. The request does not call a mailer. A failure outcome emits nothing.

### Refusals

| Code | Status | Message | When |
| --- | --- | --- | --- |
| `order_not_found` | 404 | `This order was not found.` | The id is not stored |
| `payment_not_allowed` | 409 | `This order cannot be paid.` | The order is not payable. A passed `expiresAt` the worker has not claimed yet is this code. An order that is already paid is a `201` replay, not this code |

The HTTP body for these codes is `{ code, message }` only. Pay does not reprice the order and does not read FX or VAT.

## Dependencies

- Unit 4, which inserts the order as `awaiting_payment` / `pending` with `expiresAt` ten minutes out and reserves stock
- `class-validator`, already installed
- No new package

## Out of scope

- The shop, cart, checkout, orders list, and order screen
- Writing an email-outbox row, sending mail, and the `order-email` log
- A listener on `order.paid`
- The worker expiry sweep, restock on expiry, and `abandonedOrdersCount`
- Refund
- Changing the snapshotted totals, FX rate, or VAT rate
- Automated tests, CORS, and the existing web type error

## Decisions

- This unit records the payment and emits `order.paid` after commit. The planner sentence that stored a confirmation and sent it in this unit is not the contract. The outbox table stays empty. A later sender can listen for the event.
- Both a recorded failure and a recorded success return 201. The shop treats any success status as recorded. The payment result is `paymentStatus` on the body.
- A second success returns the paid order with 201. The completed count increments once, and `order.paid` is emitted once. The order id is that replay key. There is no separate idempotency-key header.
- The conditional update is the pay check. Pay is refused once `expiresAt` has passed, even when the worker has not set payment to `expired`.
- Failure keeps the reservation and leaves both customer counters unchanged. Success keeps the reservation and increments `completedOrdersCount` only.
- The event payload is `{ orderId }`. Nothing in this unit subscribes to it.

## Open questions

- None

## Verify when done

Re-seed before the stock and counter checks. `pnpm db:seed` restores stock, FX, VAT, and both customer counters. It does not delete orders. Place a new order for each check. The create body is `ada@example.com`, keyboard quantity 2, stand quantity 1, and `FURN10`. After create, keyboard stock is 8, stand stock is 9, and the order total is 14976.

- [x] `POST /orders/:id/payments` with `{ "outcome": "failure" }` returns 201. The body is `awaiting_payment` / `failed`, `actions` is `["pay"]`, and the totals are still 320, 2496, and 14976. Keyboard stock stays 8 and stand stock stays 9. Both customer counters stay 0. One payment attempt has outcome `failure`. The email-outbox table has no row for this order. The API log for this request does not contain `order.paid`.
- [x] A second failure on that order returns 201, still `awaiting_payment` / `failed`, with two failure attempts. Stock and both counters stay as they were. `actions` is still `["pay"]`.
- [x] `{ "outcome": "success" }` on that order returns 201. The body is `confirmed` / `paid`, `actions` is `[]`, and the totals, `fxRate`, and `expiresAt` match the stored order. Stock stays 8 and 9. `completedOrdersCount` for `ada@example.com` is 1. `abandonedOrdersCount` stays 0. The attempts are two failures and one success. The API log contains `order.paid` and that order id. The email-outbox table still has no row for this order.
- [x] A second success returns 201 with `confirmed` / `paid` and `actions` `[]`. The completed count stays 1. The attempts stay two failures and one success. The API log does not contain a second `order.paid` for that order.
- [x] With the worker not claiming the row, set `expiresAt` to a time in the past on a new unpaid order and post `{ "outcome": "success" }`. The response is 409 `payment_not_allowed`. The order stays `awaiting_payment`, stock and both counters are unchanged, and no payment attempt is added.
- [x] `POST /orders/missing-order/payments` with `{ "outcome": "success" }` returns 404 `order_not_found`.
- [x] `{ "outcome": "maybe" }`, a body with no `outcome`, and `{ "outcome": "success", "currency": "GBP" }` each return 400 and do not reach the domain.
- [x] Two overlapping successes on one payable order both return 201. Payment is `paid`, one success attempt is stored, and `completedOrdersCount` increases by 1 once. `order.paid` is logged once for that order.
- [x] `apps/api` does not import `@e-commerce/simulated` on this route. The worker sweep is unchanged.
- [x] No new test file or test script
- [x] No TypeScript errors in `@e-commerce/domain`, `@e-commerce/data`, or `apps/api`
- [x] Responsive layout is N/A
- [x] `pnpm build` passes for `@e-commerce/data`, `@e-commerce/domain`, and the API. The web app is untouched
