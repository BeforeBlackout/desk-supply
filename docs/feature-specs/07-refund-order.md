# Unit 07: Refund order

## Goal

`POST /orders/:id/refund` fully refunds one confirmed, paid order. Both statuses become `refunded`, each line's quantity is added back to stock, and the stored totals stay the snapshot. After that commit the API emits `order.refunded` with the order id. Nothing listens. Customer counters stay unchanged.

## Design

There is no new screen. The refund button and the confirm dialog stay in unit 10.

Reads already draw the order page from the API. A confirmed, paid order must stay on the orders list and the order page after `actions` includes `refund`. The shop parser accepts that action and does not render a refund control. The existing refunded card already appears when either status is `refunded`. Leave its copy and layout as they are.

The body is an empty JSON object:

```json
{}
```

A recorded refund returns `200` and the stored order. `actions` is empty. Lines, coupons, rates, and totals stay the numbers from create.

```json
{
  "id": "clx...",
  "customerEmail": "ada@example.com",
  "customerName": "GB shopper",
  "status": "refunded",
  "paymentStatus": "refunded",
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

`lines` in that sample stands in for the same two lines unit 4 stored. Before the refund, `GET /orders/:id` on that paid order returns `confirmed` / `paid` and `actions` `["refund"]`.

## Implementation

### Request

Add `POST /orders/:id/refund`. Do not add a second refund route.

`RefundOrderInput` in `packages/data`, beside `PayOrderInput`, is the class-validator class. It has no fields. Export it from the data package.

The global `ValidationPipe` already uses `whitelist`, `forbidNonWhitelisted`, and `transform`. The success request sends `Content-Type: application/json` and `{}`. Any key, such as `amount`, is 400 and does not reach the domain. That 400 body stays the class-validator response.

Set `@HttpCode(200)` on the action. Nest's POST default is 201, so the decorator is what makes the success status 200.

### Transaction

The API opens one Prisma transaction and builds the order ports from that transaction client. `createDomain` receives those ports, plus the clock. The domain service is `refundOrder`. It takes `{ orderId }`. It returns `{ ok: true, value }` or `{ ok: false, code, message }`. It does not throw for a business failure, and it does not import Prisma, Nest, or `@e-commerce/data`.

The handler does not call `refundOrder` on the process-wide domain. The worker does not call `refundOrder`.

When the result is `ok: false`, the API throws inside the transaction callback so Postgres rolls back, then catches that signal and responds with `{ code, message }`. A thrown business failure must not become an unhandled 500.

Add `refund_not_allowed` to the domain failure union and to the API status map. The message is `This order cannot be refunded.` `order_not_found` stays `This order was not found.`

The conditional update is the authority. A pre-check that passes and an update that matches zero rows is still `refund_not_allowed`.

### Refund

`refundOrder` loads the order. A missing id is `order_not_found`. Any order that is not `confirmed` and `paid` is `refund_not_allowed`. That includes `pending`, `failed`, `expired`, and an order that is already `refunded`.

The update matches `id`, status `confirmed`, and payment `paid`, and sets both statuses to `refunded`. When that update matches one row, add each line's quantity back to `inStock`, in product-id order, in the same transaction. An oversell that went below zero still receives its full quantity. Do not insert a payment attempt. Do not change `completedOrdersCount`, `abandonedOrdersCount`, `expiresAt`, coupons, `fxRate`, VAT, or the minor-unit totals. Do not read FX or VAT. Do not write or update the email outbox.

Two overlapping refunds still restock once. The request that loses the update returns 409 `refund_not_allowed` and adds nothing back.

### Actions

`payActions` stays the pay check: `awaiting_payment`, payment `pending` or `failed`, and `expiresAt` still ahead. A refund action is not permission to pay.

`present` sets `actions` from that same order:

- `["pay"]` while the order is payable
- `["refund"]` while the order is `confirmed` and `paid`
- `[]` otherwise

Never both. `GET /orders`, `GET /orders/:id`, the pay response, and the refund response all use `present`. A successful pay therefore returns `actions` `["refund"]`.

`OrderAction` is `'pay' | 'refund'`.

### After commit

The HTTP response returns after the transaction commits. Only then, and only for the request that set both statuses to `refunded`, the API emits `order.refunded` with `{ orderId }` on the in-process emitter and logs `Emitted order.refunded for` that order id. Add `emitRefunded` beside `emitPaid`. Do not register a listener. A 409 emits nothing. The request does not call a mailer.

### Email

Do not change the worker. `claimPaidOrderWithoutConfirmation` still requires `confirmed` and `paid`, so a refund that lands before the outbox row means no confirmation is queued. A row that already exists is left as it is. A `pending` row is still sent on a later minute. Cancelling that row is out of scope.

### Shop parser

`loadOrders` rejects the whole list when any order fails `readOrder`. `payOrder` treats an unreadable body as a failed payment. Today `readOrder` accepts only `"pay"`.

Widen `ShopOrder.actions` and `readOrder` to `"pay"` and `"refund"`. Any other action is still unreadable. Do not add a refund button, a refund dialog route, or a refund client call. Do not change the order page layout. A confirmed order still shows the confirmed card and no refund control.

### Refusals

| Code | Status | Message | When |
| --- | --- | --- | --- |
| `order_not_found` | 404 | `This order was not found.` | The id is not stored |
| `refund_not_allowed` | 409 | `This order cannot be refunded.` | The order is not confirmed and paid, including a second refund and the request that loses a concurrent update |

The HTTP body for these codes is `{ code, message }` only.

## Dependencies

- Unit 5, which leaves a confirmed, paid order and its reserved stock
- `class-validator`, already installed
- No new package
- No migration. `refunded` is already both status enums

## Out of scope

- The refund button, the confirm dialog, and a refund client call
- Partial refunds, a refund amount, and a refund table
- Changing `completedOrdersCount` or `abandonedOrdersCount`
- Cancelling, deleting, or rewriting a confirmation row
- A listener on `order.refunded`
- The worker expiry sweep and the email crons
- Changing the snapshotted totals, FX rate, or VAT rate
- Automated tests and CORS

## Decisions

- One full refund of a confirmed, paid order. A later refund is 409, including the loser of two overlapping requests. Stock moves once. This is not the payment replay.
- The route is `POST /orders/:id/refund` with `{}` and HTTP 200. There is no new row, so the status is not 201.
- `actions` is `["refund"]` on every read of a confirmed, paid order, and `[]` after the refund. The button waits for unit 10. The shop parser accepts the token so the orders list and a successful pay still parse.
- `order.refunded` is emitted after the winning commit, with `{ orderId }`, and logged. No listener is registered.
- Customer counters stay unchanged. The open question in `project-overview.md` stays open.
- The email claim is unchanged. A refund before the outbox row skips the confirmation. An existing row is not cancelled.
- Restock runs in the refund transaction, in product-id order, so it takes product locks in the same order as create.
- When this unit ships, update `docs/architecture.md`: the refund path, `order.refunded` after commit, `actions`, and the email consequence above. Invariant 6 stays. Counters are still unchanged.

## Open questions

- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. That adjustment is still undecided. Do not invent one.

## Verify when done

Re-seed before the stock and counter checks. `pnpm db:seed` restores stock, FX, VAT, and both customer counters. It does not delete orders. Place a new order for each check. The create body is `ada@example.com`, keyboard quantity 2, stand quantity 1, and `FURN10`. After create, keyboard stock is 8, stand stock is 9, and the payable total is 14976. Pay with `{ "outcome": "success" }` before refunding. Leave the worker running for the email checks.

- [x] `GET /orders/:id` on that paid order returns 200 with `confirmed` / `paid` and `actions` `["refund"]`. `GET /orders` includes the same actions for that order. A payable order still has `actions` `["pay"]` only.
- [x] `POST /orders/:id/refund` with `{}` returns 200. The body is `refunded` / `refunded`, `actions` is `[]`, and the totals are still 320, 2496, and 14976. Keyboard stock is 10 and stand stock is 10. `completedOrdersCount` for `ada@example.com` stays 1. `abandonedOrdersCount` stays 0. The payment attempts are unchanged. The API log contains `order.refunded` and that order id, once.
- [x] A second refund of that order returns 409 `refund_not_allowed`. Stock stays 10 and 10. Both counters stay as they were. The API log does not contain a second `order.refunded` for that order.
- [x] Two overlapping refunds of one paid order return one 200 and one 409. Stock increases once, to 10 and 10. `order.refunded` is logged once.
- [x] Refunding an unpaid order, including one whose payment is `failed`, returns 409. Stock stays 8 and 9. Both counters stay unchanged. No `order.refunded` log.
- [x] A due unpaid order that the worker has expired returns 409 on refund. Stock stays at the level expiry restored. It is not added again.
- [x] `POST /orders/missing-order/refund` with `{}` returns 404 `order_not_found`.
- [x] `{ "amount": 1 }` returns 400 and does not reach the domain.
- [x] Refund a paid order before the next worker minute. After that minute the email-outbox table has no row for it, and the worker log does not contain `order-email` for it. Statuses stay `refunded` / `refunded`.
- [x] Refund a different paid order after its outbox row exists. The row's status, `attemptCount`, and payload are unchanged. A `pending` row is still sent on a later minute and logs `order-email` once. Stock is restored and both counters stay unchanged.
- [x] `apps/api` does not import `@e-commerce/simulated` on this route. The worker source is unchanged. No migration is added.
- [x] The shop still parses a paid order. The orders list loads and the order page shows the confirmed card. There is no refund button. The automated browser opened the processing screen and it did not call the API.
- [x] No new test file or test script
- [x] No TypeScript errors in `@e-commerce/domain`, `@e-commerce/data`, `apps/api`, or `apps/web`
- [x] Responsive layout is N/A
- [x] `pnpm build` passes for `@e-commerce/data`, `@e-commerce/domain`, the API, and the web app. The worker is untouched.
- [x] `docs/architecture.md` matches the decisions above
