# UI Context

The shop UI is the Desk Supply frontend already in `apps/web`. It is a light, quiet storefront: gray page, white cards, ink text, and one blue accent. Keep this interface. Do not restyle it and do not add a component library.

Reference shots of the drawn screens live in `docs/assets/`. Further order states use the same header, cards, type, and status chips.

![Shop](assets/shop.png)

![Shop with cart open](assets/shop-cart-open.png)

![Checkout](assets/checkout.png)

## Theme

Light only. There is no dark mode. The page is a cool gray. Content sits on white surfaces with a hairline border. The accent is blue, used for the primary button, links, the active nav pill, and focus. Status is a small tinted chip with a colored dot, not a change of the page theme.

The product name in the header is Desk Supply. Prices on the shop are ex-VAT. The checkout summary is where discount, VAT, and the total payable appear. Email delivery is not shown on screen.

## Colors

These values are already the colors in `apps/web`. Use them. Do not add a second palette.

| Role | CSS Variable | Value |
| --- | --- | --- |
| Page background | `--bg-base` | `#f8f9fb` |
| Surface | `--bg-surface` | `#ffffff` |
| Muted surface | `--bg-muted` | `#f4f7fb` |
| Hero / selected | `--bg-accent-subtle` | `#eaf4ff` |
| Primary text | `--text-primary` | `#192432` |
| Muted text | `--text-muted` | `#526173` |
| Primary accent | `--accent-primary` | `#005db8` |
| Accent hover | `--accent-primary-hover` | `#004e9a` |
| Accent pressed | `--accent-primary-pressed` | `#004480` |
| Brand mark | `--brand-mark` | `#122940` |
| Border | `--border-default` | `#dce3ec` |
| Error | `--state-error` | `#9e2134` |
| Error surface | `--state-error-bg` | `#fdeef0` |
| Error border | `--state-error-border` | `#b73a4a` |
| Success | `--state-success` | `#236141` |
| Success surface | `--state-success-bg` | `#e8f6ee` |
| Warning text | `--state-warning` | `#755000` |
| Warning surface | `--state-warning-bg` | `#fff3d9` |
| Info text | `--state-info` | `#005db8` |
| Disabled button | `--accent-disabled` | `#9bb8d4` |
| Scrim | `--scrim` | `#142237` at 32% opacity |

Status chips pair a surface tint, text color, and a 6px dot:

| Tone | Surface | Text | Dot |
| --- | --- | --- | --- |
| Muted | `--bg-muted` | `--text-muted` | `dot-muted` |
| Awaiting | `--state-warning-bg` | `--state-warning` | `dot-amber` |
| Paid / confirmed | `--state-success-bg` | `--state-success` | `dot-green` |
| Failed / expired | `--state-error-bg` | `--state-error` | `dot-red` |
| Refunded | `--bg-accent-subtle` | `--state-info` | `dot-blue` |

Focus uses a 2px outline in `--accent-primary`, offset 2px.

## Typography

Inter is the only face, loaded in `apps/web/app/layout.tsx` as `--font-inter` and applied as `--font-sans`. Order numbers, money, and coupon codes use Inter too. There is no separate monospace font.

| Role | Font | Variable | Size |
| --- | --- | --- | --- |
| UI text | Inter | `--font-sans` | 13px controls, 14px body |
| Page title | Inter | `--font-sans` | 36–37px bold |
| Section title | Inter | `--font-sans` | 19–22px bold |
| Caption | Inter | `--font-sans` | 11–12px |
| Code/mono | Inter | `--font-sans` | same as UI text |

## Border Radius

| Context | Class |
| --- | --- |
| Stepper buttons | `rounded-[5px]` |
| Buttons, inputs, chips, nav pill | `rounded-[7px]` |
| Cards and panels | `rounded-[10px]` |
| Product cards | `rounded-[11px]` |
| Hero band | `rounded-xl` |
| Modals | `rounded-[14px]` |

## Component Library

No third-party component library. Screens are hand-built with Tailwind in `apps/web/components/`.

- `site-header.tsx` — server `AppShell` and the top bar (mark and Shop / Orders links)
- `header-controls.tsx` — currency switch and cart button
- `cart-frame.tsx` — page frame that marks the content inert, and hosts the drawer and toasts
- `shop-screen.tsx` — shop hero
- `product-catalog.tsx` — search, sort, product grid, and Load more
- `cart-drawer.tsx` — cart drawer and the "added" toast
- `checkout-screen.tsx` — checkout form and summary. The back link and page title live on the checkout page
- `orders-screen.tsx` — all-orders list. The page title and Browse products link live on the orders page
- `status-pill.tsx` — status chip shared by the orders list and order detail
- `order-detail.tsx` — one order, payment actions, and status cards
- `refund-section.tsx` — Refunds card and confirm dialog on a paid order
- `payment-processing-screen.tsx` — full-page pay wait with a large spinner
- `icon.tsx` — the only icon component

Build a new control by copying an existing button, input, card, or chip. Do not introduce another UI kit.

## Layout Patterns

The drawn frame is 1280px wide. `AppShell` centers that width and shrinks with the viewport below it. At 1280px and wider, page padding is 56px (`px-14`) and the header is 67px, white, with a bottom border. Narrower viewports use the same colors, type, and components, with tighter page padding (`px-4`, then `px-8` from 640px).

- Header: Desk Supply mark on the left, Shop and Orders centered as a tight pair (same padded hit box; active is the blue pill), and a GBP / EUR control with the cart on the right. Checkout and order detail highlight neither tab. GBP is selected until the shopper changes it. Each price shows a spinner, then the amount in the selected currency. Cart shows the count. Checkout omits the cart button. The currency control stays usable there until the email matches one customer, then it shows that customer's currency in a muted disabled control and ignores further clicks. Hovering it shows "Customer's preference is EUR" or GBP. Leaving checkout keeps the currency, and the control works again on the shop.
- Shop: blue hero ("Everyday desk essentials"), then a row with the product count, search, and a Price + chevron sort toggle (arrow direction shows ascending or descending). The count is the full match. Search waits briefly, then asks the API. The grid starts with 20 products. Load more appends the next 20 and stays under the grid until every match is shown. Changing the search, the sort, or the header currency clears that list and loads the first 20 again. Each card has an illustration, category, name, ex-VAT price in the selected currency, and Add. A product with no drawing still shows its name, category, and price. A stored price in that currency is shown as-is. A product with only the other currency is converted from the stored FX quote and labelled with the source currency. A line under the grid says prices exclude VAT.
- Cart: a right-hand drawer, 438px, over a scrim. The current page stays visible behind it. Each line has quantity steppers and Remove. The footer has the ex-VAT subtotal, Go to checkout, and Continue shopping. The header cart button opens this drawer without leaving the page. Leaving the page closes it, so a return from checkout does not reopen it. Checkout has no cart button. Visiting `/cart` still opens the drawer over the shop. While the drawer is open, Tab and Shift+Tab stay on its controls, and closing it returns focus to the cart button.
- Checkout: a back link, then a page title. The left column is stacked white cards (email and coupon). The right column is a 420px summary: lines, subtotal, and discount. VAT and the total payable appear once the email matches one customer. While that summary recalculates, including a currency change, one spinner covers the whole order summary. Line prices stay in place under it. The delivery country is read-only text on the customer card. A short pause after a valid email calls `GET /customers?email=`, and the email field shows a spinner with "Looking up customer…" while that search runs. One match shows that customer's country and switches the currency. The coupon field and Apply stay disabled until that match. A different customer, a cleared email, or a failed lookup removes the applied coupons. No match, or more than one match, is an error under the email and leaves the country and currency unchanged. VAT is 20% for the United Kingdom and 23% for Ireland. Apply adds a coupon only when a current line matches its category. A coupon with no category matches every line. A code that matches nothing stays out of the list. A coupon already listed is removed, and the field names it, if the cart later has no matching line. Coupons stay listed while those product details are still loading. Place order sends one idempotency key for that email, those lines, and those coupons, and reuses it after a failed response. After **Place order**, a reload in that tab shows the same email and coupons and sends the same key. A reload before **Place order** is still empty. A second tab does not share the attempt. Editing the email, a line, or the coupons drops the key. A successful place clears the email, the coupon field, applied coupons, and any coupon error, restores the currency from before the customer match, clears the cart, and opens `/orders/:id`. Leaving without placing keeps the email and coupons. The email and coupon fields do not ask the browser to refill them.
- Orders: the same header and page title block, then a white table card. Browse products is a secondary bordered control. The toolbar has an order-number search and a date-range select (All, Last 30 days, Last 6 months). Search waits briefly, then asks `GET /orders`. The date range is `all`, `30d`, or `6m` on that request. The list starts with 20 orders. Load more, under the card, appends the next 20 until none remain. Changing the search or the date range clears the loaded rows and loads the first 20. The count is the match total. Columns are order (clickable id + placed time), items preview, total, order status, and payment status. A long order id truncates with an ellipsis inside its column so it stays clear of the item thumbnails; the full id is on the link title and on the order page. Clicking a row or the order id opens the detail page. Unpaid rows show a Pay now text link with the payment icon to the right of the awaiting-payment badge (no separate Pay column header), which opens `/orders/:id/paying` with a random outcome (`PAYMENT_SUCCESS_RATE` in `apps/web/lib/payment.ts`, default 80% success).
- Order detail: back link, title, and the same two-column split as checkout. The left column holds the status cards and the pay or refund action. The right card is the frozen summary. Unpaid orders (`actions` includes `pay`) show one **Purchase** control. It opens a chrome-free processing screen (no shop navbar), like a payment-provider redirect, with a large spinner, order number, and amount due. The outcome is random at the same success rate as list Pay now. After `PAYMENT_PROCESSING_MS` in `apps/web/lib/payment.ts` (default 2s) it records that outcome and returns to `/orders/:id`. Confirmed paid orders (`actions` includes `refund`) keep the confirmed card and a separate Refunds card with **Request full refund**, which opens the confirm modal and calls `POST /orders/:id/refund`.
- Modal: a centered white dialog, about 470px wide, over a darker scrim. Used to confirm a full refund on the order detail page. Keep order closes it. Confirm calls the refund API; on failure the dialog stays open with the API message.
- Toast: a small white pill near the top after an item is added, and on checkout when the matched customer's currency replaces the selected currency. On a narrow screen it wraps inside the viewport instead of running off the edge.

### Loading and recovery

- Checkout disables Place order until the matching customer and the exact cart lines, quantities, and ordered coupons have a successful quote. The previous total can stay behind the calculating overlay; it cannot be submitted. Only the current email lookup can change the customer or currency. Leaving checkout cancels the lookup. An unchanged placement retry keeps its key within the visit; an input edit discards the key, even if the shopper later reverts that edit.
- Shop and Orders restart on page one when the effective filters change. Retry repeats the failed page. A failed Load more leaves the existing rows visible, and a late page does not cross filter changes.
- On a cart pricing failure, quantities stay in the drawer and prices and the subtotal show as unavailable with a **Retry prices** control. Prices in the previous currency are not shown as current.
- Order detail and payment distinguish a truly missing order from a temporary read failure. **Retry order read** only reads the order; on the payment screen it returns to detail. The list and detail hide payment actions at `expiresAt`, then refresh the order. The worker still persists expiry.
- The refund dialog is modal: focus starts on **Keep order**, stays inside, and returns to the trigger on cancel or Escape. A failed refund leaves the dialog open with the error. A successful refund moves focus to the order heading.

Below 640px the header wraps: the mark and name stay on the first line with the currency control and, except on checkout, the cart. Shop and Orders sit centered on the second. The cart drawer uses the full viewport width until 438px is available. Product cards are one column, then two from 640px and three from 1024px. Search and sort stack. Load more stays centered under the grid. Checkout and order detail stack the summary under the form until 1024px, where the 420px summary sits beside it again. The orders list is a stacked card per order below 1024px, with the same linked id, thumbs, both statuses, total, row navigation, and Pay now beside the payment badge when unpaid; from 1024px it is the row layout (order, items, total, order status, payment status with inline Pay now). Load more stays centered under the card. The date-range select stacks under the search on narrow widths. An empty filter result shows a short message inside the card. The refund dialog stays centered, inset from the screen edges, with its actions stacked.

## Icons

Custom SVGs in `apps/web/public/desk-supply/`, drawn through `Icon` in `components/icon.tsx`. They are stroke icons, about 16–19px, except the 6px status dots. Product art is separate: every seeded product id has a flat 220×120 illustration (and keyboard/mouse keep small thumbs). `artFor` in `apps/web/lib/catalog.ts` maps id → path and tile background. Do not add a second icon set.

Use `Icon` for bag, cart, search, close, back, chevron, clock, check, email, alert, refund, payment, and the status dots. Decorative icons have empty alt text. The control next to an icon keeps a visible text label.
