# Unit 01: Order schema and seed

## Goal

A Prisma migration adds orders, order lines, payment attempts, and the email outbox, and an idempotent seed loads customers and products that can exercise every assessment branch. After migrate and seed, those customer and product rows are present and the four order tables are empty.

## Design

No product UI. The orders list will later show the order `id` as the order number. This unit does not render that screen.

## Implementation

### Migration

Add one Prisma migration under `packages/data`. Do not use `prisma db push` for these tables. Apply it with `prisma migrate`.

Keep `Customer` and `Product` as they are, including JSON `discountCoupons` and `priceList`. Add a non-unique index on `Customer.email`. A duplicate email must remain insertable, because two matches reject checkout.

New enums:

- `OrderStatus`: `awaiting_payment`, `confirmed`, `refunded`
- `PaymentStatus`: `pending`, `failed`, `paid`, `expired`, `refunded`
- `PaymentOutcome`: `success`, `failure`
- `EmailStatus`: `pending`, `sent`

Reuse `DeliveryCountry`, `OrderCurrency`, and `ProductCategory`.

`Order`

- `id` string, cuid, primary key. This is the order number.
- `customerId` foreign key to `Customer`, `onDelete: Restrict`
- `status` `OrderStatus`, default `awaiting_payment`
- `paymentStatus` `PaymentStatus`, default `pending`
- `currency` `OrderCurrency`
- `deliveryCountry` `DeliveryCountry`
- `fxRate` nullable `Decimal(20, 10)`. Null means no line was converted.
- `vatRatePercent` int. Seeded rates are 20 and 23; this column stores the percent, not a fraction.
- `couponCode` nullable string
- `couponDiscountPercentage` nullable int
- `couponCategory` nullable `ProductCategory`
- `discountTotalMinor` int
- `vatTotalMinor` int
- `totalPayableMinor` int
- `expiresAt` timestamp
- `createdAt`, `updatedAt`

No coupon was applied when `couponCode` is null. A null-category coupon has a code and a null `couponCategory`. Money columns are minor units. There is no float money column.

Index `(paymentStatus, expiresAt)` for the later unpaid sweep, and index `customerId` because Postgres does not index foreign keys on its own. No claim-token column. The worker will lock rows when that unit is built.

`OrderLine`

- `id` string, cuid, primary key
- `orderId` foreign key to `Order`, cascade delete
- `productId` foreign key to `Product`, `onDelete: Restrict`
- `productName` string
- `category` nullable `ProductCategory`
- `quantity` int
- `unitNetMinor` int
- `discountMinor` int
- `vatMinor` int
- `lineTotalMinor` int
- `converted` boolean. True only when this line's unit net came from the other currency.

Index `orderId` and `productId`. `lineTotalMinor` is that line's discounted net plus its VAT. This migration does not check the equation.

`PaymentAttempt`

- `id` string, cuid, primary key
- `orderId` foreign key to `Order`, cascade delete
- `outcome` `PaymentOutcome`
- `createdAt`

Index `orderId`. One row per attempt. The amount stays on the order.

`EmailOutbox`

- `id` string, cuid, primary key
- `orderId` foreign key to `Order`, unique, cascade delete. One row per order. Retries increment the same row.
- `payload` JSON. The confirmation document is defined when payment writes it.
- `status` `EmailStatus`, default `pending`
- `attemptCount` int, default 0
- `lastError` nullable string
- `sentAt` nullable timestamp
- `createdAt`, `updatedAt`

Index `status`.

### Model classes

Add `OrderModel`, `OrderLineModel`, `PaymentAttemptModel`, and `EmailOutboxModel` under `packages/data/src/models/`, and export them from the package entry. Each class lists the columns above. `fxRate` is `string | null` (the decimal's canonical string). `payload` is `unknown` until the payment unit defines the confirmation document. No class-validator decorators and no repository methods in this unit.

### Seed

Add `packages/data/prisma/seed.ts`, wire it as the Prisma seed command, and add root scripts that run migrate and seed through the existing env loader. The seed upserts by id and does not insert orders, lines, attempts, or outbox rows. Re-running it leaves those tables empty and does not duplicate customers or products.

Customers. Counts start at 0.

| id | name | email | country | currency | coupons |
| --- | --- | --- | --- | --- | --- |
| `cust-gb` | GB shopper | `ada@example.com` | GB | GBP | `FURN10` furniture 10% active; `ALL15` null category 15% active; `GONE20` electronics 20% expired |
| `cust-ie` | IE shopper | `caoimhe@example.com` | IE | EUR | `ELEC5` electronics 5% active |
| `cust-dup-a` | Duplicate shopper A | `dup@example.com` | GB | GBP | none |
| `cust-dup-b` | Duplicate shopper B | `dup@example.com` | IE | EUR | none |

Coupon JSON matches the assessment shape: `code`, `expired`, `discountPercentage`, `category`.

Products. `shortDescription` is one sentence. Prices are minor units. A native EUR price is a chosen amount, not `gbp × 1.17`, so a later unit can tell a stored price from a conversion. The six Desk Supply ids keep both prices and stock 10, with oversell off.

| id | name | category | stock | oversell | gbpMinor | eurMinor |
| --- | --- | --- | --- | --- | --- | --- |
| `keyboard` | Compact keyboard | electronics | 10 | false | 4800 | 5600 |
| `mouse` | Wireless mouse | electronics | 10 | false | 2400 | 2800 |
| `headset` | Studio headset | electronics | 10 | false | 6400 | 7500 |
| `stand` | Laptop stand | furniture | 10 | false | 3200 | 3800 |
| `hub` | USB-C hub | electronics | 10 | false | 3600 | 4200 |
| `mat` | Felt desk mat | furniture | 10 | false | 1800 | 2100 |
| `gbp-lamp` | Desk lamp | furniture | 4 | false | 2200 | absent |
| `eur-cable` | Charging cable | electronics | 4 | false | absent | 1500 |
| `unpriced` | Unpriced sample | electronics | 2 | false | absent | absent |
| `oversell-clip` | Cable clip | null | 0 | true | 500 | 600 |
| `sold-out-chair` | Spare chair | furniture | 0 | false | 9000 | 10500 |
| `last-unit` | Last notebook | electronics | 1 | false | 1200 | 1400 |

Absent means that key is omitted from `priceList`. Art stays in the web app. These rows do not store an image.

## Dependencies

- Existing `prisma` and `@prisma/client` in `@e-commerce/data`
- A TypeScript seed runner (for example `tsx`) as a dev dependency of `@e-commerce/data`, because the package has no seed runner today

## Out of scope

- Creating an order, pricing, coupons, stock changes, payment, expiry, email send, or refund
- class-validator, HTTP validation, and repositories
- Automated tests
- Rates client, API routes, and any change to `apps/web`
- A claim column, a second email row per order, or a separate order-number sequence
- Changing `completedOrdersCount` or `abandonedOrdersCount` on refund, and any rates retry, cache, or circuit breaker

## Decisions

- The cuid `id` is the order number. A second sequence is not worth coordinating across API instances for a local list.
- Lines freeze the product name and category, and the order freezes the coupon, because the order page and the later confirmation must not follow a later edit of the product or the customer coupon list.
- FX is `Decimal(20, 10)` because `1 / 1.17` is not money. VAT is an integer percent because this assessment only uses 20 and 23.
- Email is indexed and not unique so the duplicate-email rejection has rows to find.
- One outbox row per order. `attemptCount` and `lastError` live on that row. `payload` stays untyped JSON until payment writes it.
- Extra product rows cover a missing price, a single currency, oversell, a hard zero, a last unit, and a null category without stripping either price off the six Desk Supply products.
- No row-lock token in the schema. Locking is a query in the worker unit.

## Open questions

- None

## Verify when done

- [x] A fresh database accepts the migration
- [x] Seed upserts the four customers and twelve products, including two rows with `dup@example.com`
- [x] `gbp-lamp` has no EUR price, `eur-cable` has no GBP price, and `unpriced` has neither
- [x] `Order`, `OrderLine`, `PaymentAttempt`, and `EmailOutbox` exist and contain no rows
- [x] Money columns are integers, `fxRate` is a nullable decimal, and `vatRatePercent` is an int
- [x] `Customer.email` is indexed and not unique
- [x] Re-running the seed does not duplicate customers or products and does not insert orders
- [ ] `pnpm build` passes for the whole repo. `@e-commerce/data` builds. `apps/web` still fails on an existing `onKeyDown` type error in `components/orders-screen.tsx`, which this unit does not change
- [x] No TypeScript errors in `@e-commerce/data`
- [x] Responsive layout is N/A
