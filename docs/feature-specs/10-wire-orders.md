# Unit 10: Wire orders

## Goal

Finish the orders surface against the live API. The open all-orders list keeps reading `GET /orders`, with **Pay now** opening payment processing for a successful attempt. Order detail shows both statuses, the snapshotted summary, and only the pay or refund control that `actions` allows. A confirmed order can be fully refunded through the drawn confirm dialog. Demo `ds-1048` routes and `OrderScreen` are removed. Context docs match the live flow.

## Design

Keep Desk Supply orders and order detail from `docs/ui-context.md`. Do not restyle. No new component library.

- `/orders` is the only list: every order from `GET /orders`, client-side order-number search and date-range filter unchanged. There is no email-keyed shopper list.
- After checkout, the shopper lands on `/orders/:id`. That detail page, plus the open list, is how they reach their order.
- Unpaid detail (`actions` includes `pay`) keeps two controls: **Pay successfully** → `/orders/:id/paying?outcome=success`, **Simulate failure** → `…?outcome=failure`. The chrome-free processing screen waits `PAYMENT_PROCESSING_MS`, then calls `POST /orders/:id/payments` with that outcome and returns to `/orders/:id` (or the same page with `?notice=` on failure).
- List **Pay now** goes straight to `/orders/:id/paying?outcome=success`. It does not open the detail page first. Simulate failure stays on detail only.
- Confirmed detail (`actions` includes `refund`) keeps the confirmed card and adds a separate **Refunds** card (title, short note, bordered **Request full refund**), matching the drawn layout. The button opens the same-page modal (~470px, scrim, refund amount, Keep order / Request full refund). Confirm calls `POST /orders/:id/refund` with `{}`. Success stays on `/orders/:id` showing the refunded card. API failure keeps the modal open and shows the API `message`.
- Expired and refunded orders offer neither pay nor refund. Gate every control on `actions`, not on reinvented status rules in the web app.
- Delete `apps/web/app/orders/ds-1048/**` and `apps/web/components/order-screen.tsx`. Live `OrderDetail` owns every state.

## Implementation

### Already wired (document and keep)

The list and detail already:

1. Load `GET /orders` and `GET /orders/:id` through `loadOrders` / `loadOrder`.
2. Map statuses, totals, item thumbs, search, and date filter on the client.
3. Show the payment card when `actions` includes `pay`, with success and failure links into `/orders/:id/paying`.
4. Record payment via `payOrder` after the processing wait when `orderId` and `outcome` are set.
5. Parse `actions` including `"refund"` without rendering a refund control yet.
6. Show confirmed, failed, expired, and refunded cards from the stored snapshot.

Do not reimplement pricing, stock, or status transitions in the web app. Units 5 and 7 own those on the API and domain.

### List Pay now

In `apps/web/app/orders/page.tsx` (`present`), set `payHref` for payable rows to `/orders/${id}/paying?outcome=success` (not `/orders/${id}`). Keep stopPropagation on the Pay now link so the row click still opens detail. Search, date filter, empty filter copy, and refunded payment label stay as they are.

### Refund on order detail

Add `refundOrder(id)` in `apps/web/lib/orders-api.ts`: `POST /orders/:id/refund` with `{}`, parse the order with `readOrder`, return `ApiResult<ShopOrder>` using the same `{ code, message }` failure shape as pay.

On `OrderDetail`, when `actions` includes `refund`:

1. Render a **Refunds** card under the confirmed card (drawn copy: full refund only, no partials).
2. **Request full refund** opens a client modal using the live order id and formatted payable total.
3. **Keep order** closes the modal.
4. Confirm calls `refundOrder`, disables the confirm control while pending, and on success closes the modal and refreshes the page data so the refunded card and empty `actions` appear.
5. On `ok: false`, leave the modal open and show `message` in the dialog.

Do not change the refund API contract. Do not adjust customer counters.

### Payment processing cleanup

In `PaymentProcessingScreen`, remove the random / `ds-1048` branch. The screen only runs when the paying page has already validated `outcome` and `actions` includes `pay`. Missing or illegal outcome continues to redirect to `/orders/:id` at the page level. Default amount/id placeholders that assume `DS-1048` go away.

### Remove demo routes and OrderScreen

Delete:

- `apps/web/app/orders/ds-1048/` (all state pages under it)
- `apps/web/components/order-screen.tsx`

Fix any remaining imports. Live routes are `/orders`, `/orders/[id]`, and `/orders/[id]/paying` only.

### Context doc sync

Update these as part of this unit (same style as unit 9):

- `docs/project-overview.md` — Order management: drop the separate “shopper who has entered an email can see that customer's orders” list. The shopper opens `/orders/:id` after place; `/orders` is the open all-orders list for local review.
- `docs/architecture.md` — Auth and Access Model: remove “The shopper's own list is the orders for the email they entered.” Keep the open all-orders / pay / refund limitation.
- `docs/ui-context.md` — Orders: **Pay now** → `/orders/:id/paying?outcome=success`. Order detail: two pay controls (success / simulate failure), not one random Pay. Confirmed orders: Refunds card + same-page confirm modal that calls the refund API. Remove `ds-1048` / random-outcome wording.
- `docs/feature-specs/build-planner.md` — Unit 10 “What it builds” line: all-orders list (not a separate shopper list), detail with snapshotted breakdown and actions-gated pay/refund.

Do not invent refund counter behavior. Do not add tests (unit 11).

### Boundary

- No new API routes. No `GET /orders?email=`.
- No domain or Prisma changes.
- No restyle of list or detail.
- No automated tests.
- No change to `completedOrdersCount` / `abandonedOrdersCount` on refund.

## Dependencies

- Unit 5 Record payment (`POST /orders/:id/payments`, `actions` including `pay`)
- Unit 7 Refund order (`POST /orders/:id/refund`, `actions` including `refund`)
- Unit 9 Wire checkout (place navigates to `/orders/:id`)

None of those packages need new installs for this unit.

## Out of scope

- Email-filtered or separate shopper order list
- Changing pay, refund, list, or detail API contracts
- Partial refunds and refund counter adjustments
- Restyling Desk Supply orders screens
- Automated tests (unit 11)
- Assessment write-up (unit 12)
- Access control on the open list

## Decisions

- One open all-orders list. Place → `/orders/:id` is how the shopper opens their order. Context docs are reworded so they no longer promise a second email-keyed list.
- Detail keeps **Pay successfully** and **Simulate failure**. List **Pay now** opens processing with `outcome=success` immediately.
- Refund is a same-page modal on live `OrderDetail`, gated by `actions` includes `refund`, calling the existing refund endpoint. Failure keeps the modal open with the API message.
- Delete `ds-1048` demos and `OrderScreen`. Remove the random payment fallback.
- `ui-context.md` (and overview / architecture / planner blurb) sync to this live flow during the unit.

## Open questions

- A full refund still does not change `completedOrdersCount` or `abandonedOrdersCount`. That stays undecided. Do not invent an adjustment here.

## Verify when done

- [ ] `/orders` lists live orders; search and date filter still work client-side
- [ ] Payable row **Pay now** opens `/orders/:id/paying?outcome=success` (not the detail page) and records a successful payment after the wait
- [ ] Order detail **Pay successfully** / **Simulate failure** record the matching outcome and return to `/orders/:id` with the right statuses
- [ ] Paying an order that is no longer payable redirects to detail without recording a payment
- [ ] Confirmed paid detail shows the Refunds card; unpaid, expired, and refunded do not
- [ ] Confirm refund calls the API, restocks once (already proven in unit 7), leaves counters unchanged, and shows the refunded card on the same URL
- [ ] Refund API error keeps the modal open with the API message
- [ ] `actions` is the gate: no pay control without `"pay"`, no refund control without `"refund"`
- [ ] `apps/web/app/orders/ds-1048/**` and `order-screen.tsx` are gone; processing has no random/`ds-1048` fallback
- [ ] `project-overview.md`, `architecture.md`, `ui-context.md`, and the planner unit 10 blurb match the decisions above
- [ ] Card layout, colors, and type match the existing orders screens
- [ ] No TypeScript errors
- [ ] No console errors on the happy path
- [ ] Responsive at mobile and desktop (list cards below 1024px; refund dialog actions stacked)
- [ ] Project build passes
