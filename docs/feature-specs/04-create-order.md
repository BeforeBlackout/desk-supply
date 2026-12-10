# Unit 04: Create order

## Goal

`POST /orders` places one order for the single customer with that email. It reserves stock, including an oversell when the product allows it, and returns the lines, quantities, matching-line discount, VAT, and the snapshotted total. A bad email, an unknown product, a missing price, a missing VAT rate, a bad coupon, or a last-unit conflict returns one failure and leaves no order. A later change to the stored FX quote or VAT rate does not change that order.

## Design

Checkout, the orders list, and the order page call this API. The body has no currency and no country. The order uses the customer's `orderCurrency` and `deliveryCountry`. There is no payment attempt and no email row on create. Customer counters stay as they are.

`couponCodes` is the list, in the order the shopper applied them. Omit it, or send `[]`, for no coupon. Each code is applied to the amount left after the earlier codes. The order stores that list as `OrderAppliedCoupon` rows. The HTTP body still returns `coupons` as an array.

```json
{
  "email": "ada@example.com",
  "lines": [
    { "productId": "keyboard", "quantity": 2 },
    { "productId": "stand", "quantity": 1 }
  ],
  "couponCodes": ["FURN10"]
}
```

`couponCodes` may be omitted or `[]`. That places the order with no coupon.

A success response is `201` and the stored order. `actions` is `["pay"]`. Lines are in request order.

```json
{
  "id": "clx...",
  "status": "awaiting_payment",
  "paymentStatus": "pending",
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
  "lines": [
    {
      "position": 0,
      "productId": "keyboard",
      "productName": "Compact keyboard",
      "category": "electronics",
      "quantity": 2,
      "unitNetMinor": 4800,
      "discountMinor": 0,
      "vatMinor": 1920,
      "lineTotalMinor": 11520,
      "converted": false
    },
    {
      "position": 1,
      "productId": "stand",
      "productName": "Laptop stand",
      "category": "furniture",
      "quantity": 1,
      "unitNetMinor": 3200,
      "discountMinor": 320,
      "vatMinor": 576,
      "lineTotalMinor": 3456,
      "converted": false
    }
  ],
  "actions": ["pay"]
}
```

`coupons` is `[]` when the request has no coupon. `fxRate` is the stored scale-10 string when any line was converted, and `null` when every unit net was already in the customer's currency.

## Implementation

### Request

Add `CreateOrderInput` in `packages/data`. It is the class-validator class for this body, not a database row.

- `email` is required and passes `IsEmail`.
- `lines` has at least one entry. Each entry has a non-empty `productId` and an integer `quantity` of at least 1.
- The same `productId` appears once. A repeat is 400.
- `couponCodes` is optional. Omitted and `[]` mean no coupon. An empty string, a repeated code, or a non-string entry is 400.
- Each code is compared later as the exact string. Do not trim it and do not change its case.

The global `ValidationPipe` already uses `whitelist`, `forbidNonWhitelisted`, and `transform`. A missing email, a bad email, an empty line list, a quantity of 0, a duplicate product id, or an extra key such as `currency` is 400 and does not reach the domain. That 400 body stays the class-validator response.

`POST /orders` reads this body.

### Transaction

The API opens one Prisma transaction and builds the order ports from that transaction client. `createDomain` receives those ports, plus the clock. The domain service is `createOrder`. It returns `{ ok: true, value }` or `{ ok: false, code, message }`. It does not throw for a business failure, and it does not import Prisma, Nest, or `@e-commerce/data`.

The handler does not call `createOrder` on the process-wide domain used for the catalog. Catalog reads stay outside this transaction. The worker does not call `createOrder`.

When the result is `ok: false`, the API throws inside the transaction callback so Postgres rolls back, then catches that signal and responds with `{ code, message }`. A thrown business failure must not become an unhandled 500. Default isolation is enough. The conditional stock update below is the race check.

`createdAt` is `clock.now()`. `expiresAt` is that same instant plus 10 minutes. The API clock is `() => new Date()`. The insert writes `createdAt` from the clock.

### Pricing

Load the customer rows with that exact email, case-sensitive, before looking at products. Zero rows is `customer_not_found`. More than one row is `customer_ambiguous`. `Ada@example.com` does not match `ada@example.com`.

Load the products named by the lines. The catalog product record stays free of stock. This use case has its own read: `id`, `name`, `category`, `gbpMinor`, `eurMinor`, `inStock`, and `allowSellingWhenOutOfStock`. Parse `priceList` the same way as the catalog. A usable price is a non-negative integer. A missing key, a float, a negative number, or any other JSON value is not a price.

Walk the lines in request order:

- An id with no row is `product_not_found`. Stop at the first one. `unpriced` is a row, so it is not this code.
- A row with neither usable price is `product_not_priced`. Stop at the first one. This check runs after every id is known, so an unknown id later in the list wins over an unpriced row earlier in the list.

Price each remaining line in the customer's `orderCurrency` with the catalog rule. A native minor price is used as stored and `converted` is false. Only the other currency is converted, and `converted` is true. Conversion is the same scale-10 integer multiply and divide, rounding half away from zero. No new math package. Do not call `packages/simulated`.

Read the stored VAT percent for the customer's country. A missing VAT row is `rates_unavailable`. Check VAT before FX. When any line has `converted: true`, read the one quote from the other currency into the customer's currency. A missing quote is `rates_unavailable`. When every line is native, do not fail on FX, and store `fxRate` as `null`. Store the quote's canonical 10-decimal string, not a JavaScript number.

For each line, in minor units:

- `lineNet` is `unitNetMinor * quantity`.
- A matching coupon takes `round(lineNet * percent / 100)` off. Anything else has discount 0.
- VAT is `round(discountedNet * vatRatePercent / 100)`.
- `lineTotalMinor` is the discounted net plus that VAT.

`round` divides in integers and rounds half away from zero: a remainder of exactly half rounds away from zero. `15%` of 10 minor units is 1.5, which rounds to 2. The order's `discountTotalMinor` and `vatTotalMinor` are the sums of the line discounts and line VAT. `totalPayableMinor` is the sum of `lineTotalMinor`.

Seeded checks, from a fresh seed:

| Customer | Lines | Coupon | Stored result |
| --- | --- | --- | --- |
| `ada@example.com` | keyboard 2, stand 1 | `FURN10` | GBP, VAT 20, `fxRate` null. Keyboard discount 0, VAT 1920, line 11520. Stand discount 320, VAT 576, line 3456. Totals 320, 2496, 14976. |
| `ada@example.com` | `eur-cable` 1 | none | Unit 1282, `converted` true, VAT 256, line 1538. `fxRate` `0.8547008547`. |
| `caoimhe@example.com` | `eur-cable` 1 | `ELEC5` | Unit 1500, discount 75, discounted net 1425, VAT 328, line 1753. `fxRate` null, VAT 23. |
| `caoimhe@example.com` | `gbp-lamp` 1 | none | Unit 2574, `converted` true, VAT 592, line 3166. `fxRate` `1.1700000000`. |
| `ada@example.com` | `oversell-clip` 2 | `ALL15` | Unit 500, discount 150, VAT 170, line 1020. Stock becomes `-2`. |

The `ELEC5` VAT step is `1425 * 23 / 100 = 327.75`, and the remainder rounds away from zero to 328.

### Coupon

Parse `discountCoupons` into `code`, `expired`, `discountPercentage`, and `category`. Ignore a JSON entry that is not that shape. Match each `couponCodes` entry to `code` exactly, in the order sent.

For each code:

- A code already used earlier in this request is `coupon_invalid`, message `Coupon ${code} is already applied.`
- No matching entry on this customer is `coupon_invalid`, message `Coupon ${code} isn't valid.`
- `expired: true` is `coupon_invalid`, message `Coupon ${code} has expired.`
- A coupon that matches no line is `coupon_invalid`, message `Coupon ${code} doesn't apply to any item in this order.`

A null coupon category matches every line. A null product category matches only a null coupon category. `FURN10` on a keyboard-only order matches nothing and creates no order. `FURN10` on keyboard plus stand matches the stand and discounts only that line. `ALL15` matches `oversell-clip`. An expired code is rejected even when it would also have matched no line.

Each matching coupon then takes its percent off the remaining ex-VAT amount of the lines it matches. VAT runs once after the whole list. Store the list as `OrderAppliedCoupon` rows, in that order, as code, percent, and category (`position` starting at 0). An order with no coupon has no applied-coupon rows; the HTTP body still returns `coupons: []`.

### Stock

After the coupon checks, walk the lines in request order. A line with `allowSellingWhenOutOfStock` false and `quantity` greater than `inStock` is `insufficient_stock`. Stop at the first one. Message: `Not enough stock for Last notebook.` using that product's name. Create nothing and leave every stock count unchanged.

Then decrement inside the same transaction, one `updateMany` per product, in `productId` ascending order. The update sets `inStock` down by the quantity and matches only a row that allows oversell or still has `inStock` greater than or equal to the quantity. Zero rows updated is `insufficient_stock` for that product. The API rolls the transaction back, including any earlier decrement in that request.

An oversell product decrements below zero. Two concurrent orders cannot both reserve the last unit of a product that disallows oversell. One request with keyboard quantity 1 and `last-unit` quantity 2 fails the pre-check: keyboard stays at its previous stock and `last-unit` stays at 1.

### Stored order

One migration adds a non-null integer `position` on `OrderLine`, unique per `(orderId, position)`. The order tables are empty, so there is nothing to backfill. Do not use `db push`. Add `position` to `OrderLineModel`.

Insert the order and its lines in this transaction. `position` is 0 for the first request line. Status is `awaiting_payment`. Payment status is `pending`. The line stores `productName`, `category`, `quantity`, `unitNetMinor`, `discountMinor`, `vatMinor`, `lineTotalMinor`, and `converted`. Do not insert a payment attempt or an email-outbox row. Do not change `completedOrdersCount` or `abandonedOrdersCount`.

The repository returns the stored order and its lines ordered by `position`. The HTTP body is that snapshot plus `actions: ["pay"]`. There is no read route in this unit. A check that the snapshot survived a rate edit reads the order row from Postgres.

### Failures

The domain result carries one code. Validation 400 comes first. Then stop at the first business failure in this order: customer, unknown product in request order, unpriced product in request order, VAT, FX, coupon, stock.

| Code | Status | Message |
| --- | --- | --- |
| `customer_not_found` | 422 | `No customer has this email.` |
| `customer_ambiguous` | 422 | `More than one customer has this email.` |
| `product_not_found` | 404 | `Product missing-id was not found.` |
| `product_not_priced` | 422 | `Product unpriced has no price.` |
| `rates_unavailable` | 503 | `VAT for GB is not stored.` or `FX quote EUR→GBP is not stored.` |
| `coupon_invalid` | 422 | One of the three coupon sentences above |
| `insufficient_stock` | 409 | `Not enough stock for {product name}.` |

The HTTP body for these codes is `{ code, message }` only. `product_not_found` is the new row in the code table.

## Dependencies

- Unit 1 order tables, customers, and products
- Unit 2 stored FX quotes and VAT rates
- `class-validator` and `class-transformer`, already installed in unit 3
- No new package

## Out of scope

- The shop, cart, checkout, orders list, and order screen
- Payment, the confirmation email, unpaid expiry, and refund
- A `GET` order or list route
- Calling `packages/simulated` while placing the order
- Changing `completedOrdersCount` or `abandonedOrdersCount`
- Removing a coupon from the customer after the order is stored, or an idempotency key
- Automated tests, CORS, and the existing web `onKeyDown` type error

## Decisions

- An unknown product id is `product_not_found` at 404. The catalog can skip an unknown id. Create order cannot drop a line the shopper sent. `product_not_priced` stays the code for a stored row with neither usable price.
- A repeated product id is a 400 from the input class. The cart already has one line per product, and stock is reserved once.
- Coupon codes match exactly, including case. `furn10` is `coupon_invalid`.
- A coupon that matches no line is `coupon_invalid` and creates no order. A coupon that matches some lines is stored and discounts only those lines.
- `fxRate` is null when no line was converted. A missing FX row fails the order only when a line needs that quote. A missing VAT row always fails the order.
- `OrderLine.position` is the request order. Postgres does not promise insert order, and the later order screen follows the cart.
- The API opens the transaction. Stock uses one conditional `updateMany` per product, in product-id order. A business failure rolls that transaction back.
- Business checks stop at the first code: customer, unknown product, unpriced product, VAT, FX, coupon, then stock.

## Open questions

- None

## Verify when done

Re-seed before a check that names an absolute stock count. `pnpm db:seed` restores stock, FX, and VAT. It does not delete orders created by these checks.

- [ ] `POST /orders` with `ada@example.com`, keyboard quantity 2, stand quantity 1, and `FURN10` returns 201. The body matches the sample: totals 320, 2496, and 14976, `fxRate` null, VAT 20, both statuses, `actions: ["pay"]`, and lines at positions 0 and 1. Keyboard stock is 8 and stand stock is 9. The customer counters are still 0. The new order has no payment attempt and no email-outbox row. `expiresAt` is `createdAt` plus 10 minutes.
- [ ] The same request with `eur-cable` quantity 1 and no coupon returns unit 1282, `converted` true, VAT 256, line 1538, and `fxRate` `0.8547008547`.
- [ ] `caoimhe@example.com`, `eur-cable` quantity 1, and `ELEC5` returns unit 1500, discount 75, VAT 328, line 1753, `fxRate` null, and VAT 23.
- [ ] `caoimhe@example.com` and `gbp-lamp` quantity 1 returns unit 2574, `converted` true, VAT 592, line 3166, and `fxRate` `1.1700000000`.
- [ ] `ada@example.com`, `oversell-clip` quantity 2, and `ALL15` returns line 1020 and leaves `inStock` at `-2`.
- [ ] After a successful order, editing the stored FX quote and the customer's VAT percent leaves that order's `fxRate`, `vatRatePercent`, line amounts, and total unchanged in Postgres.
- [ ] `FURN10` with only keyboard returns 422 `coupon_invalid` and does not change stock. `GONE20` returns 422 and the expired sentence. `ELEC5` for Ada returns 422. `furn10` returns 422.
- [ ] `nobody@example.com` returns 422 `customer_not_found`. `Ada@example.com` returns the same code. `dup@example.com` returns 422 `customer_ambiguous`.
- [ ] Product id `missing-id` returns 404 `product_not_found`. `unpriced` returns 422 `product_not_priced`. A body that lists `unpriced` and then `missing-id` returns `product_not_found`.
- [ ] `last-unit` quantity 2 returns 409 `insufficient_stock` and leaves stock at 1. Keyboard quantity 1 plus `last-unit` quantity 2 leaves both stocks unchanged and creates no order.
- [ ] Two overlapping orders for `last-unit` quantity 1, from a fresh seed, end with stock 0, one order, and one 409.
- [ ] With the GB VAT row removed, Ada's keyboard order returns 503 `rates_unavailable` and creates no order. With only `fx-eur-gbp` removed, that keyboard order still returns 201 and `fxRate` null. The same deletion makes an `eur-cable` order for Ada return 503. `pnpm db:seed` restores the rows.
- [ ] An empty `lines` array, quantity 0, a repeated product id, `couponCodes: [""]`, a repeated code, and a `currency` field each return 400 and do not reach the domain.
- [ ] `apps/api` does not import `@e-commerce/simulated`. The worker is unchanged.
- [ ] No new test file or test script
- [ ] No TypeScript errors in `@e-commerce/domain`, `@e-commerce/data`, or `apps/api`
- [ ] Responsive layout is N/A
- [ ] `pnpm build` passes for `@e-commerce/data`, `@e-commerce/domain`, and the API. The web app is untouched and still has the existing `onKeyDown` type error in `components/orders-screen.tsx`.
