# Unit 12: Browser e2e flows

## Goal

Playwright in repo-root `e2e/` walks the shopper paths that the smoke test only opens: place an order with one eligible coupon, pay successfully, fail a payment and retry it, refund a paid order, pay from the orders list, and stop on an unknown or ambiguous email. It also places an Ireland euro order, a converted-price product, and a second coupon, and it stops on insufficient stock, an empty cart, an expired coupon, and a coupon that matches no line. Cable clip is the oversell. The suite uses the existing web and API on ports 3100 and 3101 against `ecommerce_test`.

## Design

No new shop screen. Tests drive the Desk Supply UI that is already wired. Queries use the accessible names the shopper sees (role, label, heading, button). There is no screenshot assertion and no new `data-testid`.

One Chromium desktop project, the same Desktop Chrome device already in `e2e/playwright.config.ts`. No second viewport. The worker process is not started. Email delivery and the 10-minute expiry are not waited on.

The orders list is newest first. The smoke test must open the seeded Compact keyboard order by that product name on the visible row, not by `.first()`, because flow tests create newer orders in the same run.

## Implementation

Keep `pnpm test:e2e:web` as the entry. It already prepares `ecommerce_test`, builds web and API, and runs Playwright. `e2e/global-setup.ts` still truncates orders once and inserts the unpaid Compact keyboard order. Flow tests do not truncate, reseed, or call Prisma. They do not call the API except through the pages they click.

Set `workers: 1` in `e2e/playwright.config.ts`. Leave `fullyParallel: false`, `retries: 0`, and `reuseExistingServer: false`. Payment assertions wait on visible status text with an expect timeout of at least 10 seconds, because `PAYMENT_PROCESSING_MS` is 2 seconds before the app returns to the order. Do not treat a fixed sleep as the only wait.

Add `e2e/shopper.ts` for shared browser steps. `testMatch` stays `*.spec.ts`, so this helper is not a test. One spec file per area: `orders.spec.ts`, `payment.spec.ts`, `coupons.spec.ts`, `checkout.spec.ts`, and `stock.spec.ts`. Leave `e2e/smoke.spec.ts` in place, with the selector change in the last section.

Shopper steps, all through the page:

- Search with the "Search products" field, wait until the product heading is visible, and click **＋ Add** on that card. The header reads `Cart (1)`.
- Open the cart and follow **Go to checkout**.
- Fill **Email address**. Ada is `ada@example.com`. Wait until the customer card shows United Kingdom before placing. A blocked email waits until its message is visible instead.
- A coupon is typed in **Coupon code** and submitted with **Apply**. Wait until **Calculating new total** is gone and **Place order** is enabled.
- After **Place order**, the URL is `/orders/<id>`. Read that id from the URL. The header reads `Cart (0)`.

Pay, retry, refund, and list Pay now place Compact keyboard with Ada and no coupon. The Ireland order also places that keyboard, for Caoimhe. Laptop stand is used twice: once with `FURN10`, and once with `FURN10` then `ALL15`. Keyboard and Laptop stand both start at `inStock` 10 after `pnpm test:db:prepare`. Last notebook starts at 1, Spare chair and Cable clip at 0.

### Place order

Search **Laptop stand**. Checkout as `ada@example.com`. Apply `FURN10`. The applied line shows 10% off furniture. Place the order.

The order page shows:

- Heading `Order #` plus the id from the URL
- Order status **Placed**
- Payment status **Awaiting payment**
- Customer **GB shopper**, email `ada@example.com`, delivery **United Kingdom**
- Line **Laptop stand**, quantity 1
- Subtotal **£32.00**
- Discount **Discount · FURN10** with **−£3.20** (the same minus sign the order summary already renders)
- **VAT (United Kingdom, 20%)** of **£5.76**
- Order total **£34.56**
- **Pay successfully** and **Simulate failure**
- No **Request full refund**

`Cart (0)` is visible. **Pay successfully** is not clicked in this test.

### Pay success

Place Compact keyboard as Ada with no coupon. The unpaid order shows **Placed**, **Awaiting payment**, line **Compact keyboard**, and order total **£57.60** (subtotal £48.00, discount £0.00, VAT £9.60).

Click **Pay successfully**. The processing screen shows **Processing payment** and the order id. Shop and Orders are not on that screen. The app then returns to `/orders/<id>`.

The order shows **Confirmed**, **Paid**, **Order confirmed**, and **Request full refund**. **Pay successfully** and **Simulate failure** are gone.

### Pay failure then retry

Place Compact keyboard as Ada with no coupon. Click **Simulate failure**. After processing, the same order shows **Placed**, payment **Failed**, and **Payment unsuccessful**. **Pay successfully** and **Simulate failure** are still there. The cart stays `Cart (0)`.

Click **Pay successfully**. The order then shows **Confirmed**, **Paid**, and **Request full refund**. The failure notice and both pay links are gone.

### Refund

Place Compact keyboard as Ada with no coupon, then pay successfully until **Request full refund** is visible. Click that button. The dialog is titled **Request a full refund?**. Confirm with the **Request full refund** button inside the dialog, not the button that opened it.

The dialog closes. The order shows order status **Refunded**, payment status **Refunded**, and **Refund completed**. **Pay successfully**, **Simulate failure**, and **Request full refund** are gone. The order total stays **£57.60**.

### List Pay now

Place Compact keyboard as Ada with no coupon and read the id from `/orders/<id>`. Open `/orders`. Search that id in **Search by order number**. The visible row shows **Placed**, **Awaiting payment**, and **Pay now**.

Click **Pay now**. The URL contains `/orders/<id>/paying?outcome=success`. **Processing payment** is shown, then the order page shows **Confirmed** and **Paid**. This test does not click **Simulate failure**.

### Blocked emails

Two tests. Each adds Compact keyboard and opens checkout, then types the email. Neither places an order.

- `nobody@example.com` shows **No customer has this email.**
- `dup@example.com` shows **More than one customer has this email.**

In both, the URL stays `/checkout`, **Place order** stays disabled, and the checkout summary still lists **Compact keyboard** at quantity 1. Checkout omits the cart button, so these tests do not read `Cart (1)` on that page. United Kingdom does not appear as the matched customer country.

### Ireland euro order

Search **Compact keyboard**. Checkout as `caoimhe@example.com`. The customer card shows **IE shopper** and **Ireland**. Apply `ELEC5`. The applied line shows 5% off electronics. Place the order.

The order page shows Compact keyboard, subtotal **€56.00**, **Discount · ELEC5** **−€2.80**, **VAT (Ireland, 23%)** **€12.24**, and order total **€65.44**.

### Converted price

Search **Charging cable** while the shop currency is GBP. The card shows **Converted from EUR** and **£12.82**. Add it and checkout as `ada@example.com` with no coupon. Place the order.

The order summary shows Charging cable, subtotal **£12.82**, VAT **£2.56**, and order total **£15.38**.

### Second coupon

Search **Laptop stand**. Checkout as `ada@example.com`. Apply `FURN10`, then `ALL15`. The second line shows 15% off every item, and the discount becomes **−£7.52**. Place the order.

The order summary shows **Discount · FURN10, ALL15**, **−£7.52**, VAT **£4.90**, and order total **£29.38**.

### Stock edges

- **Spare chair** (stock 0, no oversell). Checkout as Ada. The page shows **Not enough stock for Spare chair.** The URL stays `/checkout` and **Place order** stays disabled.
- **Last notebook**, quantity 2 (stock 1, no oversell). Same refusal: **Not enough stock for Last notebook.** A separate test then places quantity 1. The order shows subtotal **£12.00**, VAT **£2.40**, and total **£14.40**.
- **Cable clip** (stock 0, oversell allowed). Checkout as Ada and place quantity 1. The order shows subtotal **£5.00**, VAT **£1.00**, and total **£6.00**.

### Empty cart and refused coupons

- Open the cart with nothing in it. It says **Your cart is empty.** and **Go to checkout** is not a link. `/checkout` repeats that empty copy, keeps **Place order** disabled, and says **Add a product before placing your order.**
- Compact keyboard as Ada, then `GONE20`. The page shows **This coupon has expired.** The coupon is not applied. The keyboard stays in the summary.
- Compact keyboard as Ada, then `FURN10`. The page shows **This coupon doesn't apply to any item in this order.** The coupon is not applied. **Place order** stays enabled because the cart and the customer are still valid. The test does not place that order.

### Smoke order

In `e2e/smoke.spec.ts`, open `/orders` and activate the visible control named `Open order …` whose row includes **Compact keyboard**. Flow tests place that same product, and the list is newest first, so the match is the last visible row with that name — the unpaid order globalSetup inserted. Then expect the order heading, **Compact keyboard**, **Placed**, and **Awaiting payment**. Do not use the first order link on the page.

## Dependencies

- @playwright/test (already the runner for `e2e/`)
- Existing `pnpm test:e2e:web`, `ecommerce_test`, and the seeded customers and products

## Out of scope

- Starting the worker, asserting `order-email`, or waiting for the 10-minute unpaid expiry
- A second currency on the shop header before checkout, or a product with neither price
- Calling the API or Prisma from a flow test to skip the shop UI
- Truncating or reseeding inside each test
- A mobile Playwright project
- GitHub Actions, path filters, build, and deploy (unit 13)
- The assessment write-up (unit 14)
- Restyling the shop
- A refund counter change (`completedOrdersCount` and `abandonedOrdersCount` stay an open product question, and these tests do not read those counters)

## Decisions

- One database prepare per `pnpm test:e2e:web` run. globalSetup still inserts the single smoke order after that. Flow tests share the database and do not reset it.
- The smoke test finds the Compact keyboard row by product name because new orders sort above it. Flow tests also order that product, so the match is the last visible row (the seeded unpaid order).
- `workers: 1` so the two spec files do not place orders against `ecommerce_test` at the same time.
- One test per flow, split by area: `orders.spec.ts`, `payment.spec.ts`, `coupons.spec.ts`, `checkout.spec.ts`, and `stock.spec.ts`. Shared clicks live in `e2e/shopper.ts`.
- The place-order test is Laptop stand + `ada@example.com` + `FURN10`. Pay, retry, refund, and list Pay now place Compact keyboard with Ada and no coupon, so that single coupon is asserted once. Caoimhe places the same keyboard in euros with `ELEC5`. Charging cable is the converted GBP price. A second place applies `FURN10` then `ALL15`. Spare chair and a two-unit Last notebook stop on checkout. Quantity 1 of Last notebook and Cable clip are placed. Empty cart, `GONE20`, and `FURN10` on an electronics line stop before an order.
- Unknown and ambiguous emails are separate tests. Both stop on checkout with the API sentence already shown under the field. The summary still lists the keyboard, because checkout omits the cart button.
- Desktop Chrome only. The worker is not part of this suite.
- Assertions are visible labels and amounts from `formatPrice` (`en-GB`). Payment waits on those labels for at least 10 seconds.

## Open questions

- None for this unit. Refund counters stay open in `project-overview.md`. The unit 13 deploy target stays open for that spec.

## Verify when done

- [ ] `orders.spec.ts`, `payment.spec.ts`, `coupons.spec.ts`, `checkout.spec.ts`, and `stock.spec.ts` cover place with `FURN10`, pay success, failure then retry, refund, list Pay now, unknown email, ambiguous email, Caoimhe euros with `ELEC5`, Charging cable converted to GBP, `FURN10` then `ALL15`, Spare chair, Last notebook quantity 2 and quantity 1, Cable clip, empty cart, `GONE20`, and `FURN10` on an electronics line
- [ ] Those tests use the shop UI only. They do not import Prisma or call the API directly
- [ ] The place-order test shows Placed, Awaiting payment, Laptop stand, discount −£3.20, VAT £5.76, total £34.56, and `Cart (0)`
- [ ] Pay success ends Confirmed and Paid, with Request full refund and no pay links
- [ ] Failure leaves Placed and Failed with both pay links, and the retry ends Confirmed and Paid
- [ ] Refund ends both statuses Refunded, shows Refund completed, and removes pay and refund actions
- [ ] List Pay now opens `/paying?outcome=success` for the order just placed and ends Confirmed and Paid
- [ ] `nobody@example.com` and `dup@example.com` stay on checkout with Place order disabled, Compact keyboard still listed, and no United Kingdom
- [ ] The smoke test still opens the seeded unpaid Compact keyboard order after the flow tests have created newer orders
- [ ] `pnpm test:e2e:web` passes on ports 3100 and 3101 against `ecommerce_test`
- [ ] Playwright stays at one worker, desktop Chromium, and does not start the worker
- [ ] No TypeScript errors
- [ ] No console errors
- [ ] Responsive at mobile and desktop — N/A (desktop project only; layout is unchanged)
- [ ] Project build passes (`pnpm test:e2e:web` already builds web and API)
