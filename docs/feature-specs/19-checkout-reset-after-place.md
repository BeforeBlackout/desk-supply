# Unit 19: Checkout reset after place

## Goal

After a successful place, the next checkout starts with an empty email, an empty coupon field, no applied coupons, and no coupon error. Leaving checkout without placing keeps the email and coupons for that order.

## Design

No new layout, color, or copy. The email and coupon cards stay as they are.

The email input and the coupon input do not ask the browser to refill a previous value. The coupon form does not either. The email input stays `type="email"`. Remove `autoComplete="email"`.

A coupon that no longer matches a non-empty cart is still removed, and the field still names it. That message is not shown for the order that just succeeded.

## Implementation

### Why the second order fails

`cacheComponents` keeps `/checkout` mounted and hides it with React Activity. Email, applied coupons, and `couponMessage` survive the trip to the order page.

Place then calls `clear()`, so the cart is empty while that screen is still mounted. The checkout render treats an empty cart as no match and sets `{code} doesn't apply to any item in this order.` The email stays. New lines do not clear that message. Opening checkout for the next order shows the error immediately, with the previous email still in the field.

### Success path

In the successful `placeOrder` branch, one update does all of the following, and only then calls `router.push`:

- email `''`
- coupon draft `''`
- coupon message `null`
- applied coupons `[]`
- `releaseCustomerCurrency()` so the header returns to the currency from before the customer match, and the control unlocks

Clear the cart in that same update. Do not empty the cart first. An earlier empty cart, with the email and coupons still set, is what writes the false error.

An empty email already drops the lookup, the quote, and the place message, and it skips the empty-cart drop because there is no current shopper. Do not add a second copy of those rules.

A failed place leaves the email, coupons, coupon message, and currency lock as they are.

### Leaving without placing

Navigating away without a successful place does not clear the form. Activity may keep it. Coming back to add a line still shows that email and those coupons. A refresh still starts empty, because this state is not stored.

`keepCustomerCurrency` on hide stays. It must not put the locked customer currency back after the success path has already released it.

### Docs

- `docs/architecture.md` — checkout email and coupons stay for the current order, including while the page is hidden, and clear on refresh. A successful place also clears them before the order page opens. The email and coupon fields do not use browser autofill.
- `docs/ui-context.md` — the checkout bullet says a successful place clears the email, the coupon field, applied coupons, and any coupon error, then opens the order. Leaving without placing keeps them.
- `DECISIONS.md` — one line: the next order starts from a blank checkout; the browser is not asked to refill the email or coupon.

## Dependencies

- Unit 9 (live checkout)
- Unit 17 (quote bound to the current email, lines, and coupons)

## Out of scope

- Remembering the email for the next order
- Clearing the form when the shopper only leaves checkout
- Changing coupon match rules, quote, idempotency, or place errors
- Cart `localStorage`, the order page, and payment
- Unit 18 (worker tick) and unit 15 (`AI_USAGE.md`)

## Decisions

- New planner row 19, and it is the next unit to implement. Unit 18 stays specced and waits. Unit 15 stays missing.
- Reset only after a successful place. A return to the shop to add a line keeps the email and coupons.
- Browser autofill is off for the email field, the coupon field, and the coupon form. Clearing React state is not enough, because `autoComplete="email"` can refill the address.
- The form reset and the cart clear are one update, before navigation, so the hidden checkout cannot record `{code} doesn't apply` for the order that just succeeded.
- The success path calls `releaseCustomerCurrency()` itself. Hide must not leave the next visit on the previous customer's currency.

## Open questions

- None

## Verify when done

- [ ] After a successful place, with checkout still mounted and the cart already empty, the email input is empty, the coupon input is empty, no coupon is listed, and the page does not show "doesn't apply"
- [ ] That success path calls `releaseCustomerCurrency()` before navigation
- [ ] A failed place keeps the email and the applied coupon
- [ ] Leaving checkout without placing does not clear them
- [ ] The email input, the coupon input, and the coupon form set `autoComplete="off"`, and the email input does not set `autoComplete="email"`
- [ ] A coupon that matches no current line is still refused with the existing message
- [ ] Playwright places an order that uses `ALL15`, adds another product, opens checkout, and sees an empty email and no "doesn't apply" message
- [ ] Architecture, UI context, and decisions match the rules above
- [ ] No TypeScript errors in `apps/web`
- [ ] Desktop and a narrow checkout width: the same fields, no layout change
- [ ] `pnpm --filter @e-commerce/web test` passes, and the Playwright coupon flow passes
