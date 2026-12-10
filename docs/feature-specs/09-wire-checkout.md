# Unit 09: Wire checkout

## Goal

Checkout reviews the live cart with discount, VAT, and the payable total from the API, then places a real order. Customer lookup, that customer's coupons, and the stored delivery country replace the old local mocks. An unknown or ambiguous email is shown and creates no order. Leftover mock helpers and `/checkout/invalid` are removed. The card layout stays.

## Design

Keep the Desk Supply checkout from `docs/ui-context.md`: back link, title, left stacked cards (email / customer, coupon), right 420px summary. Do not restyle. No new component library.

- Lines and quantities come from the cart provider. Catalog prices for those ids load through the existing catalog API. Product art still resolves locally.
- Email lookup is `GET /customers?email=` after a short debounce. The field shows a spinner and "Looking up customer…" while that request runs. Exact case-sensitive match.
- One match shows the customer's name, read-only delivery country (`United Kingdom` / `Ireland`), and locks the header currency to `orderCurrency`. A toast fires when that lock changes the selected currency. Clearing the email, switching to another address, or a failed lookup releases the lock and drops applied coupons.
- Zero matches or more than one match shows the API `message` under the email. Country and currency stay as they were. Quote and Place order stay off.
- Coupons are free-text Apply against that customer's codes only. Several codes may apply, in the order applied. Client-side checks cover empty, unknown, expired, already applied, and category fit (including a null-category coupon matching every line). A listed code is removed when the cart no longer has a matching line; the field names the dropped codes. While product details for a line are still loading, a coupon that needs that category stays listed.
- Subtotal and line prices show from the cart as soon as catalog rows arrive. Discount, VAT label, and payable total come from `POST /orders/quote` once one customer matches. One spinner covers the whole summary while quoting or while pricing refreshes; line prices stay under it.
- Empty cart: stay on `/checkout`, show "Your cart is empty.", and keep Place order disabled.
- Place order calls `POST /orders` with email, lines, and `couponCodes` in apply order. Success clears the cart and navigates to `/orders/:id`. Failure keeps the shopper on checkout and shows the API `message`.
- Pay, refund, and orders-list polish stay in unit 10. Landing on the new order id is enough for this unit.

## Implementation

### Already wired (document and keep)

The screen in `apps/web/components/checkout-screen.tsx` and the helpers in `apps/web/lib/orders-api.ts` already:

1. Debounce a valid email and call `lookupCustomer`.
2. Lock currency through the cart provider on one match.
3. Quote with `quoteOrder` when the matched customer, lines, and applied coupons are ready.
4. Apply / drop coupons by category against the customer's coupon list.
5. Place with `placeOrder`, clear the cart, and `router.push` to `/orders/${id}`.
6. Surface lookup, quote, and place failures from `{ code, message }`.

Do not reimplement pricing, coupons, stock, or status rules in the web app. Units 3 and 4 already own those on the API and domain.

Seed emails for walkthrough: `ada@example.com` (GB, GBP, `FURN10` / `ALL15` / expired `GONE20`), `caoimhe@example.com` (IE, EUR, `ELEC5`), `dup@example.com` (ambiguous), any other address (not found).

### Remove local checkout mocks

In `apps/web/lib/checkout.ts`, delete the unused local stack: `deliveryCountries`, local `coupons` (`MINUS10`, `KEYS10`, …), `simulatedShoppers`, `lookupShopper`, `findCoupon`, `couponError`, `buildQuote`, and the types only those helpers need (`Shopper`, `ShopperLookup`, `DeliveryCountry`, `Coupon`, `QuoteProduct`, `QuoteLine`, `Quote`).

Keep `emailError` and `formatDiscount` (and any imports they still need). Checkout must not import a local shopper table or a local VAT calculator.

### Remove `/checkout/invalid`

Delete `apps/web/app/checkout/invalid/page.tsx`. Invalid email is the live error state on `/checkout`. Do not add a replacement demo route.

### Update UI context wording

In `docs/ui-context.md`, replace the checkout sentence that says the email lookup uses a "simulated customer" with the live API lookup (`GET /customers?email=`). Keep the spinner copy, country lock, coupon rules, and summary spinner as written. Do not change colors, type, or layout.

### Boundary

- Do not change create-order, quote, or customer-lookup API contracts.
- Do not add tests (unit 11).
- Do not invent refund counter behavior.
- Do not restyle checkout or add a coupon picker beyond the existing Apply field.
- Do not wire pay or refund controls (unit 10).

## Dependencies

- Unit 4 Create order (`POST /orders`, `POST /orders/quote`, `GET /customers?email=`)
- Unit 8 / 3 Wire shop / Catalog prices (cart lines priced from the catalog API)

None of those packages need new installs for this unit.

## Out of scope

- Pay success / failure UI and refund button (unit 10)
- Orders list search, date filter, and list polish beyond what already reads the API (unit 10)
- Restyling Desk Supply checkout
- Automated tests (unit 11)
- Refund customer-counter decision
- Changing create-order pricing or coupon rules in the domain

## Decisions

- Spec the full checkout wire as the source of truth even though most of the flow already ships; remaining code work is cleanup and doc sync.
- Delete dead mock helpers in `checkout.ts` instead of leaving them for unit 10.
- Remove `/checkout/invalid` rather than keeping an alias or a fixed invalid demo.
- Update `ui-context.md` so lookup is described as the customers API, not a simulated table.
- Several of the matched customer's coupons may apply, in apply order. That matches `project-overview.md`. The planner line "one customer coupon" means the customer's coupons replace the old local stack, not a hard limit of one code.
- Empty cart stays on checkout with the existing empty copy.
- Successful place clears the cart and opens `/orders/:id`.
- Unit 9 ends at checkout + navigation. Unit 10 owns remaining orders-surface actions.

## Open questions

- None

## Verify when done

- [ ] `ada@example.com` with a furniture line lists `FURN10`; applying it updates discount, VAT, and total from quote
- [ ] Electronics-only cart refuses `FURN10` on Apply and still quotes without it; adding a furniture line allows `FURN10`
- [ ] Removing the last matching line drops the listed category coupon and names it in the coupon field
- [ ] `ALL15` applies with any lines; `GONE20` shows expired and is not applied
- [ ] `caoimhe@example.com` locks EUR, shows Ireland, and quotes with IE VAT
- [ ] Unknown email and `dup@example.com` show an error under the email, create no order, and leave Place order disabled
- [ ] Place order for Ada creates a real order, clears the cart, and opens `/orders/:id` with that id
- [ ] Place / quote failures (for example `insufficient_stock` or `coupon_invalid`) stay on checkout and show the API message
- [ ] Empty cart on `/checkout` shows "Your cart is empty." and does not place
- [ ] `apps/web/lib/checkout.ts` no longer exports local shoppers, local coupons, or `buildQuote`
- [ ] `/checkout/invalid` is gone
- [ ] `docs/ui-context.md` describes the customers API lookup, not a simulated customer table
- [ ] Card layout, colors, and type match the existing checkout
- [ ] No TypeScript errors
- [ ] No console errors on the happy path
- [ ] Responsive at mobile and desktop (stacked summary below 1024px)
- [ ] Project build passes
