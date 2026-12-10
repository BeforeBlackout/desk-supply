# Unit 20: Order snapshot integrity

## Goal

A placed order keeps the buyer and the coupons from that moment, and Postgres rejects a status, currency pair, payment, or amount the domain is not allowed to store.

## Design

No shop change. Order JSON stays the same: `customerName`, `customerEmail`, and `coupons` as `{ code, discountPercentage, category }` in apply order. Checkout, the orders list, and the confirmation email do not gain fields or copy.

## Implementation

### Buyer snapshot

Add required `customerName` and `customerEmail` on `Order`. Create copies them from the matched customer in the same insert as the lines. A later edit of `Customer` does not change the order.

`toStored` in `packages/data/src/order-store.ts` reads those columns. It stops reading `customer.name` and `customer.email` for the order view. `customerId` stays, with `onDelete: Restrict`, so pay and expiry can still update the counters.

The domain already builds `ConfirmationPayload` from `StoredOrder`. Once the stored order carries the snapshot, the outbox payload uses that name and email. `EmailOutbox.payload` stays JSON.

Backfill existing orders from the related customer, then set both columns `NOT NULL`. `packages/data/prisma/seed-smoke-order.ts` writes them on the unpaid keyboard order.

### Applied coupon rows

Replace `Order.appliedCoupons` with `OrderAppliedCoupon`:

- `orderId` and `position` are the primary key
- `code` (`String`), `discountPercentage` (`Int`), `category` (`ProductCategory`, nullable)
- `order` relation, `onDelete: Cascade`
- no foreign key to `DiscountCoupon`

`position` is the apply order, starting at 0, the same way an order line numbers its request position. Create writes one row per applied coupon in that order. A read returns them ordered by `position` as the existing `AppliedCoupon` list. An order with no coupon has no rows.

The migration copies each JSON element into a row at its array index, then drops `Order.appliedCoupons`. Skip a JSON element that is not `{ code, discountPercentage, category }` the way `readApplied` skips one today; do not fail the migration on a bad element. New writes do not have that skip. The table and the checks below are the shape.

`OrderModel.appliedCoupons` can stay the in-memory list. Domain ports (`AppliedCoupon`, `PricedOrder.coupons`, idempotency comparison of codes) stay. The HTTP body stays an array.

Add `"OrderAppliedCoupon"` to the truncate lists in `packages/data/prisma/seed-smoke-order.ts`, `apps/api/tests/helpers/db.ts`, and `apps/worker/tests/helpers/db.ts`.

### Database checks

Prisma 6 does not model these. Put them in the same migration's SQL, and comment each one above the relevant model in `schema.prisma`.

Status pairs on `Order`, and no others:

- `awaiting_payment` with `pending`, `failed`, or `expired`
- `confirmed` with `paid`
- `refunded` with `refunded`

Currency pair on `Customer` (`orderCurrency`) and on `Order` (`currency`):

- `GB` with `GBP`
- `IE` with `EUR`

One successful payment: a partial unique index on `PaymentAttempt.orderId` where `outcome = 'success'`. Failed attempts stay unlimited.

Bounds:

- `OrderLine.quantity > 0`
- `OrderLine.position >= 0` and `OrderAppliedCoupon.position >= 0`
- `discountPercentage` from 0 through 100 on `DiscountCoupon` and on `OrderAppliedCoupon`
- `vatRatePercent` from 0 through 100 on `Order` and on `VatRate`
- minor units `>= 0`: order discount, VAT, and payable totals; line unit net, discount, VAT, and line total; `PriceList.gbpMinor` and `eurMinor` when they are not null

Do not constrain `Product.inStock`. A product that may sell with no stock is decremented below zero.

The domain keeps writing only legal rows. A check failure is a database error, not a new order failure code.

### Docs

Update the storage sentences in the same change:

- `docs/architecture.md` — an order snapshots buyer name and email, and applied coupons are rows (code, percent, category, position), not JSON. The outbox payload stays JSON.
- `docs/code-standards.md` — drop the sentence that `Order.appliedCoupons` stays JSON. Name `OrderAppliedCoupon` and the buyer columns.
- `DECISIONS.md` — the freeze stays; the applied list is a child table with no coupon foreign key, so a later coupon edit cannot rewrite the order. Name and email are frozen the same way. Status, currency pair, one success, and the bounds above are database checks because Prisma 6 will not model them.
- `docs/feature-specs/04-create-order.md` — the sentence that stores the list on `appliedCoupons` now stores `OrderAppliedCoupon` rows. The JSON shape of the API does not change.
- `docs/progress-tracker.md` — this unit when it ships.

Do not rewrite the historical completed note that an earlier migration left `appliedCoupons` as JSON.

## Dependencies

- Unit 4 (order insert and the applied list)
- Unit 5 (payment attempts and the single success)
- Unit 6 (confirmation payload built from the stored order)
- Postgres via the existing Prisma migration path. No new package.

## Out of scope

- Shop layout, copy, and API response shape
- Deriving `completedOrdersCount` or `abandonedOrdersCount`
- Making `Customer.email` unique
- Folding `PriceList` into `Product`, or forbidding the `unpriced` product
- A trigger that recomputes header totals from lines
- Merging `FxQuote` and `VatRate`
- Changing `EmailOutbox.payload` into columns
- An idempotency request hash
- `Product.inStock >= 0`
- Unit 15 (`AI_USAGE.md`)

## Decisions

- New planner row 20. Units 1–19 stay as they are. Unit 15 is already filled in `AI_USAGE.md`.
- Buyer name and email are columns on the order, copied at insert. Reads and the confirmation payload use them. The customer row remains the live record for lookup and counters.
- Applied coupons are snapshot rows with no foreign key to `DiscountCoupon`. The freeze from the earlier JSON decision stays; the column type is what changes. Position starts at 0.
- Checks and the one-success index live in migration SQL. The Prisma schema only comments them.
- `inStock` may be negative. Oversell depends on that.
- The HTTP `coupons` array and the domain `AppliedCoupon` type stay.

## Open questions

- None

## Verify when done

- [x] A new order stores `customerName` and `customerEmail` from the customer at insert
- [x] Renaming that customer, then reading the order, still returns the original name and email
- [x] A confirmation payload built for that order uses the same name and email
- [x] Two coupons on one order are `OrderAppliedCoupon` rows at positions 0 and 1, with code, percent, and category, and `GET /orders/:id` still returns `coupons` in that order
- [x] An order with no coupon has no applied-coupon rows and returns `coupons: []`
- [x] Existing JSON coupons are copied to rows in array order, and `Order.appliedCoupons` is gone
- [x] Inserting `confirmed` + `pending`, `GB` + `EUR`, a second `success` payment for one order, a line quantity of 0, or a coupon percent of 101 fails in Postgres
- [x] A product that oversells can still take `inStock` below zero
- [x] Domain ports and the shop order types are unchanged
- [x] Architecture, code standards, decisions, and the unit 4 storage sentence match the rules above
- [x] No TypeScript errors in `packages/data`, `packages/domain`, `apps/api`, and `apps/worker`
- [x] Responsive check is N/A
- [x] `pnpm --filter @e-commerce/data build` passes, and the API Postgres integration suite passes, including the new snapshot and constraint cases
