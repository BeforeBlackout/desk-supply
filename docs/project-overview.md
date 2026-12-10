# Orders

## Overview

This is the Orders module for a local e-commerce application. Customers and products already exist. A shopper browses products in a selected currency (`GBP` or `EUR`), identifies with an existing customer email, and places an order in that customer's currency. The order shows quantities, any eligible coupon, VAT, and the total payable. Payment, the confirmation email, exchange rates, and VAT rates are simulated. There is no login. A separate orders list shows every order so each status and action can be exercised.

The module exists to complete an assessment: run locally, make the order rules reliable, and document the assumptions below. Customer registration, authentication, customer management, and product management are already out of scope.

## Goals

1. A shopper with an existing email can place an order and see a reviewed total in that customer's currency, including coupon, VAT, and any required currency conversion.
2. Payment success, payment failure, a 10-minute unpaid expiry, and a full refund each produce the statuses, stock changes, and customer counters defined below, without the shopper's browser staying open.
3. A successful payment is not delayed or undone by confirmation-email delivery, and a temporary email failure does not drop the notification.
4. An orders list shows every matching order, 20 at a time, both statuses, and only the actions that status allows.

## Core User Flow

1. The shopper browses the catalog in `GBP` or `EUR`. No email is required. Use the product's price in that currency when it exists. When it does not, convert the other stored price. Browse prices follow the latest stored FX quote.
2. The shopper enters an email at checkout. The email must match exactly one existing customer. Any other result stops the flow. The order uses that customer's `orderCurrency` and `deliveryCountry`. Checkout cannot change either value.
3. The shopper chooses one or more products and quantities, and may apply one or more of that customer's coupons.
4. The shopper reviews lines, quantities, discount, VAT, and the total payable, then places the order. Placement reserves stock and freezes the rates and totals on the order. Repeating that same place reserves stock once.
5. The shopper simulates a successful or unsuccessful payment. A failure can be retried until the payment expires.
6. A successful payment confirms the order and emits `order.paid` after the payment commits. The screen does not send email.
7. If the order is still unpaid 10 minutes after creation, its payment status becomes `expired` even when the browser is closed.
8. The shopper, or anyone using the orders list, can open the order, see both statuses, and run the action that status allows. A confirmed order can be fully refunded.

## Features

### Catalog and pricing

- Products and customers are existing data. This module does not create or edit them.
- An order uses the customer's stored `deliveryCountry` (`GB` or `IE`) and `orderCurrency` (`GBP` or `EUR`). Checkout cannot change either value.
- Prices are stored in minor currency units and exclude VAT. A product may have `gbpMinor`, `eurMinor`, or both.
- The catalog prices in the requested currency (`GBP` or `EUR`). An order charges in the customer's `orderCurrency`. In both cases, use the native price in that currency when it is present. Convert from the other currency only when the native price is missing. If neither price is stored, the catalog omits the product and it cannot be ordered.
- A product category is `furniture`, `electronics`, `lighting`, `stationery`, `storage`, or none. The shop loads 20 priced products, then Load more appends the next 20. Search matches the name or category, and the list sorts by the priced amount. The full seeded list is in `docs/catalog-products.md`.
- Seeded coupons still use `furniture`, `electronics`, or no category. A `lighting`, `stationery`, or `storage` line is discounted only by a coupon with no category.
- Exchange rates and VAT rates come from simulated services in `packages/simulated`, not from application config and not from the network. The values are deterministic: `1 GBP = 1.17 EUR`, GB VAT `20%`, IE VAT `23%`. The inverse FX rate is `1 / 1.17`, stored at decimal scale 10.
- The worker queries FX every 30 minutes and VAT once a day, and stores the results. Browse reads the stored FX rows. Checkout reads the stored FX and VAT rows. Neither queries the simulated services during the shopper's request.
- A failed query keeps the last stored rate or VAT percent and records the failure. The seed inserts both FX directions and both VAT rates, so a fresh database already has values.
- The catalog converts with the stored FX quote. If the quote row a conversion needs is missing, that catalog request fails and returns no list. A failed refresh does not remove the row. When no VAT rate is stored for the customer's country, checkout cannot be completed. On create-order, a missing VAT rate, or a missing FX quote that a line must use, is `rates_unavailable`. A quote that no line uses is left unread, and the order stores a null FX rate.
- On creation, store the FX rate used (if any), the VAT rate, and the minor-unit totals. A later refresh of the stored rates does not change that order. Payment, the order page, and the confirmation email use the snapshot.
- Per line, in minor units, round half away from zero after each step: convert the unit net only when needed, multiply by quantity, apply each coupon percent in order to the remaining amount of matching lines, then add VAT on that line's discounted net. The order total is the sum of discounted nets plus line VAT.

### Checkout and coupons

- An order contains one or more products with quantities. Every line names a stored product. An unknown id is rejected and the order is not created.
- The shopper may apply several of that customer's coupons, in the order sent. Each code matches the stored code exactly, must not be expired, and must not be repeated. A missing, expired, foreign, repeated, or no-match coupon is rejected and the order is not created.
- Coupons apply one after another to the remaining ex-VAT amount. A coupon discounts only lines whose product category matches the coupon category. A coupon with a null category discounts every line. A product with a null category is discounted only by a null-category coupon. The order stores the applied list, in that order, as code, percent, and category.
- VAT is applied once, after every coupon, on each line's discounted net.

### Stock

- A line may exceed `inStock` only when `allowSellingWhenOutOfStock` is true. Otherwise the order is rejected.
- Creating an order decrements `inStock` by the ordered quantity. That decrement is the reservation. An oversell-flagged product is still decremented and may go below zero.
- A failed payment does not release the reservation. The shopper can retry until expiry.
- Unpaid expiry adds the reserved quantity back.
- Successful payment leaves the decrement in place.
- A full refund adds the full quantity back.
- Two concurrent orders cannot both reserve the last unit of a product that does not allow selling when out of stock.
- A repeated place of the same email, lines, and coupons reserves that stock once. A different order is a new reservation.

### Payments

- Payment has no provider. **Purchase** (order detail) and **Pay now** (orders list) each open a processing wait, then record success about 80% of the time (`PAYMENT_SUCCESS_RATE` in `apps/web/lib/payment.ts`).
- A new order is `awaiting_payment` with payment `pending`.
- A failed attempt sets payment to `failed` and leaves the order `awaiting_payment`. Another attempt is allowed until the deadline.
- A successful attempt sets payment to `paid` and the order to `confirmed`. A later success on that paid order returns the stored order. It does not add another attempt, does not increment `completedOrdersCount` again, and does not emit `order.paid` again.
- Ten minutes after creation, an order that was never successfully paid has its payment status set to `expired`. The order stays `awaiting_payment`. No further payment is allowed. A paid order must not expire.
- `expiresAt` is the schedule. Paying successfully leaves the order paid, so the expiry claim skips it. Each worker instance also runs the same check every minute and claims due unpaid orders with `FOR UPDATE SKIP LOCKED`. Expiry can land up to a minute after the deadline. It does not depend on the browser, an open page, or a later customer request.

### Confirmation email

- A successful payment emits `order.paid` with the order id after the payment transaction commits. The payment request writes no outbox row and sends no mail.
- The worker queues one confirmation for each confirmed, paid order that has none. The payload is that order's snapshot: customer, currency, country, discount, VAT, payable total, and each line's name, quantity, and line total.
- Each delivery try has about a 30% chance to fail. A failure leaves the row `pending` and the next minute retries it. A success sets the row `sent` and logs `order-email` with the order id and recipient. A later pass leaves a `sent` row alone.
- Queuing and delivery run in the worker after payment has committed, so they do not delay the payment response and they do not change a paid order.
- A delivery failure leaves the order `confirmed` and the payment `paid`. The row stays `pending` and the next minute retries it. The notification is not discarded.

### Refunds

- Only a confirmed, paid order can be refunded, and only in full. The refund is a simulated success. There is no partial refund.
- The order becomes `refunded` and the payment becomes `refunded`. Stock is restored as described above.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. `completedOrdersCount` records a successful payment. `abandonedOrdersCount` records an unpaid expiry.

### Order management

- After placing an order, the shopper opens `/orders/:id` for that order.
- An open orders list at `/orders` shows every matching order, 20 at a time, with no login. Search matches the order id. The date range is all orders, the last 30 days, or the last 6 months. It exists so every status and action can be reviewed locally. It is not a production access model. There is no separate email-keyed shopper list.
- Each order shows its lines, quantities, discount, tax, snapshotted total, order status, and payment status.
- Available actions are: pay, while the order is `awaiting_payment` and payment is `pending` or `failed`; refund, while the order is `confirmed` and payment is `paid`. Expired and refunded orders offer neither.

### Customer order counts

- Successful payment increments that customer's `completedOrdersCount` by 1.
- Unpaid expiry increments `abandonedOrdersCount` by 1.
- A failed payment attempt changes neither count.
- There are no customer-management screens.

## Scope

### In Scope

- Browse products, create an order, review totals, simulate payment, expire unpaid orders, simulate a confirmation email, and fully refund a paid order.
- Currency conversion and VAT lookup through simulated services, with totals frozen on the order.
- Stock reservation, release, and restock as defined above.
- Checkout by email and an unauthenticated list of all orders.
- Local setup, seeded customers and products, automated tests for the rules above, and a short record of assumptions.

### Out of Scope

- Customer registration, authentication, access management, customer management, and product management.
- Real payment, email, FX, or tax providers, and any cloud deployment.
- Partial refunds.
- Changing a customer's country or currency at checkout.
- A production access model for the all-orders list. Locally, that list is open. That is a known limitation.
- Visual design beyond a usable layout at different screen sizes.

## Success Criteria

1. A catalog request for `GBP` or `EUR` returns ex-VAT minor prices in that currency with no email. A native price is used as stored. A product priced only in the other currency is converted from the stored FX quote. A product with neither price is absent. An unknown email, or an email that matches more than one customer, cannot create an order.
2. A placed order's stored total matches the line calculation: native or converted unit net, quantity, coupons in order on the remaining amount, then VAT. A later change from either rate service does not change that order. A coupon that is missing, expired, not this customer's, repeated, or matches no line does not create an order.
3. A failed refresh leaves the seeded or previously stored numbers in place, and the catalog reads the stored FX quote. If the FX row a catalog conversion needs is missing, the catalog request fails and returns no list. A missing stored VAT rate blocks checkout and does not create an order. A missing FX quote blocks create-order only when a line needs that conversion.
4. An order that asks for more than `inStock` is rejected unless the product allows selling when out of stock. A successful reservation is held through a failed payment, released on unpaid expiry, kept after payment, and restored on full refund.
5. A failed payment can be retried. Success sets the order to `confirmed` and payment to `paid`, increments `completedOrdersCount`, and emits `order.paid` after commit. The screen does not wait for email.
6. A failed email delivery leaves the paid order confirmed, and the notification remains available to retry.
7. An order that is unpaid 10 minutes after creation becomes payment `expired` with no browser session, releases stock, and increments `abandonedOrdersCount`. A paid order does not expire.
8. A full refund of a confirmed order sets both statuses to `refunded` and restocks the quantity. It does not change `completedOrdersCount` or `abandonedOrdersCount`.
9. The all-orders list shows every matching order, 20 at a time, both statuses, and only the pay or refund action that status allows.
