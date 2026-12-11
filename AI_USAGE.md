# AI usage

Used Cursor for development

## Development

### Spec-driven development

I asked an agent to read the written context before changing code, and to update the matching file when behavior changed. `AGENTS.md` is that instruction, and the order to read in.

- `docs/project-overview.md` is the product. It states the shopper flow, the order rules, and the scope. Login, customer management, and product management are already out.
- `docs/architecture.md` is the system. It names each process and package, what that part is allowed to do, and how orders are stored. The shop calls the API. The API and the worker call the domain. Only the worker expires orders, refreshes FX and VAT, and sends mail. Postgres holds the rows, including the email outbox.
- `docs/ui-context.md` is the Desk Supply look: colors, type, and the existing screens. Live data is wired into that layout.
- `docs/code-standards.md` is how code is written. Order rules stay in `packages/domain`. A business failure is `{ ok: false, code, message }`. Tests follow the layers already chosen.
- `docs/ai-workflow-rules.md` is how a change is made. One unit at a time. The agent uses the behavior those files already state and does not invent a rule they do not contain. A missing requirement is written as an open question in the progress tracker, and that part of the work stops.
- `docs/progress-tracker.md` is where the work stands: the current phase, what is finished, open questions, and the next unit.
- `docs/feature-specs/build-planner.md` is the full list of units, in order, with what each one builds and which earlier units it needs.
- The unit spec is that one unit: the behavior, what it leaves out, and how to tell it is done.

Each unit was then implemented from that spec.

Unit 25 is the request log. I asked for a way to see bad requests and slow queries locally. The API and the worker write JSON to stdout: one line per request with `X-Request-Id`, a line for a query at 100ms or slower (SQL text, no parameters), and a summary for every worker tick. The root README lists those lines. They are not written up as a limitation.

### Skills

I installed the skills I usually use with `npx essential-skills@latest`. That package is mine. I used some of them while planning and building the units. The package contains:

- `/grill-me` — interview a plan or design before building it.
- `/review-code` — review work since a fixed point, against the repo standards and the spec.
- `/specify-context` — bootstrap the project context docs, one unfilled file at a time.
- `/create-feature-spec` — write a unit spec and update the progress tracker.
- `/fix-tech-debt` — find README, TODO, and FIX markers, group them, and plan the fix.
- `/request-refactor-plan` — interview, then file a GitHub issue with a small-commit refactor plan.
- `/apply-solid-principles` — apply SRP, OCP, LSP, ISP, and DIP to named or changed modules.
- `/create-commit` — split work into logical conventional commits.
- `/apply-prettier` — format files with the project's Prettier.
- `/fix-lint` — fix Biome or ESLint issues.
- `/apply-style-guide` — apply a repo style guide, or Google's if the repo has none.
- `/write-handoff` — compact a conversation so the next agent can continue.
- `/develop-with-tdd` — write the tests first, watch them fail, then write the code.
- `/write-unit-tests` — write unit tests for named units.
- `/write-e2e-tests` — write end-to-end tests for the files provided.
- `/apply-best-practices` — React and Next.js performance rules from Vercel.

## Research

### FX and VAT

I asked an agent how FX and VAT should flow: when they apply, how often to refetch, what to cache, what a failed fetch does, how to store a rate without losing precision, and whether a coupon comes off before VAT.

The rates are dynamic. The worker refreshes FX every 30 minutes and VAT once a day and stores the rows. Browse and checkout read those rows. One attempt per tick. A failed refresh keeps the last number. The seed is the first snapshot. The FX rate is `Decimal(20, 10)`, so a conversion such as `1 / 1.17` is stored in full. Money stays integer minor units, and each pricing step rounds half away from zero. Coupons discount the remaining ex-VAT amount of matching lines, in the order sent. VAT is added after that, on each line. The order snapshots the rate and the totals, so a later refresh leaves a placed order unchanged.

## Refactor

### `apps/web`

I asked an agent to go through `apps/web` and split a module where one job had been mixed with another. Request state belongs in a hook, pure shaping in `lib/`, and markup in a presentational component. Shop behavior and the Desk Supply look stayed as they were.

The pass covered checkout, the cart, the orders list, and the product catalog. Checkout kept its state shapes. `useCart()` stayed the public cart API. Web unit tests and the web build checked that behavior stayed the same. UX ideas from that pass stayed proposals.

## Issue investigation

### Second-order coupon error

I found this by using the shop. Apply `ALL15`, place the order, add different items, and open checkout again. The previous email is still filled in, and the page says that coupon does not apply.

I asked an agent to go further than that path and check the cases around it. The ones I named: a failed place keeps the email and coupons, and leaving to add a line, without placing, keeps them too. The pass also found cases of its own. Checkout stays mounted after navigation, so emptying the cart on place was treated as a coupon mismatch. Browser autofill can put the email back after the form state is cleared.

The fix clears the email, coupons, and coupon error only after a successful place, and the email and coupon fields set `autoComplete` to `off`.

## Testing

### Manual testing

I kept using the shop by hand while the suites were in place. That is a separate pass from the automated runs. The coupon error above is one thing it turned up.

### Cases worth automating

I set the roadmap. Domain Vitest holds the business rules. Postgres integration and Nest HTTP e2e hold the races I named: two creates for the last unit, pay against expiry, and two refunds. I asked an agent to look for flows I had missed, and for anything worth adding beside the cases I had already named. The layers and the scenarios are in `TESTING.md`.

## Analysis

### Schema

I asked an agent to read the assessment's customer and product shape against the Prisma schema, and to name structural problems and a more normal form.

Coupons and prices arrived as nested objects on the customer and the product. A coupon needs one code per customer. A product needs one price list, with a price missing allowed for either currency. Those constraints belong on rows, so `DiscountCoupon` and `PriceList` are tables. `Customer.email` stays indexed and is not unique, because two customers can share an email and checkout requires exactly one match. `Order.appliedCoupons` stays JSON. That list is the snapshot of what the order applied, not a live relation.

### Reliability decisions

I asked an agent to review `DECISIONS.md` and push back on the tradeoffs, not only explain them. The pass named what to keep (Postgres outbox instead of Redis, domain boundary, pay before mail) and what was weak: discovery-based queuing without an attempt cap, a per-process Next order cache under multi-web, process clocks for pay and expiry, and `order.paid` / `order.refunded` reading like an unfinished event bus when they were only logs.

I chose the fixes in that thread: three send attempts then `failed`, drop the shop order cache, use Postgres `now()` for pay and expiry, keep the pay/refund logs, leave email non-unique and the refund counters as they are, and document the outbox discovery lag. That became unit 22 (`docs/feature-specs/22-reliability-hardening.md`). The agent wrote the unit, implemented it, and updated the reviewer docs in the same change.

### Limitations

I asked an agent to go through `LIMITATIONS.md` and say what was actually worth changing, especially the line that payment writes no outbox row.

The order row is already the signal the worker scans. It inserts the confirmation and attempts the send on the same pass once it finds a confirmed, paid order with no row. The wait of about a minute is the cron. Writing the outbox row inside the payment transaction would record the intent at commit time, and the first send would still wait for the next tick. A refund before the worker runs would also start a confirmation, which today's discovery path skips, and a payload bug in that insert would roll the payment back. I left pay as it is.

The part worth changing is that the mailer runs inside the same database transaction as the insert. A crash after the sender accepts the message rolls the row back and the next tick sends again. A mailer that throws never commits the row, so that order is rediscovered every minute and never reaches `failed`. Pending retries are also claimed first, so they can fill the whole batch of 100.

I chose three mitigations, specced as unit 24 (`docs/feature-specs/24-confirmation-lease-health-and-rate-lock.md`):

- Commit the claim first. `claimedAt` is set and `attemptCount` is incremented, then the mailer runs, then a second transaction records the outcome and clears `claimedAt`. Another worker skips a row claimed in the last two minutes. A throw counts as one of the three attempts. There is no new email status.
- A tick still handles at most 100 rows, and at most 80 of those are pending retries. The rest of the tick is for paid orders that have no outbox row yet.
- `GET /health` on the API and the worker runs `SELECT 1` (200 `{ ok: true }`, 503 `{ ok: false }`). No new package. Each FX pair and each VAT country locks that row, queries the source, then writes the number and `lastOutcome` in one transaction, so two workers cannot disagree on the outcome for a moment.

A crash after the sender accepts the message and before the outcome commits can still deliver twice. Closing that needs an idempotency key on a real sender, which stays in `DEPLOYMENT.md`. Unit 24 is implemented.

These stayed as they are. Login in front of the open list and the mutations, real payment, mail, FX, and tax providers, partial refunds, a unique normalized customer email, and product images in object storage are production follow-ups. The browser hides pay at the deadline and Postgres `now()` allows or refuses it. An unfinished place stays in `sessionStorage` for that tab. While the worker is down, payment is refused after `expiresAt` and stock stays reserved until a later tick. The screen still does not show email status. The GitHub link is still a handover step, not a unit.
