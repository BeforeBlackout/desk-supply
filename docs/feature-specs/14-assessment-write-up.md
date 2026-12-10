# Unit 14: Assessment write-up

## Goal

A reviewer can clone the repo, start it from the root README, and follow links to a production architecture diagram, the decisions, the business assumptions, the limitations, the test strategy, and the production steps. Seeded customers and the product rows that exist to exercise a rule live in one seed overview. `AI_USAGE.md` states that the work was spec-driven and stops there.

## Design

No product UI. Do not restyle the shop.

The assignment brief stays `ASSESMENT.md`. Do not edit it. The six context files stay the engineering record. These reviewer files do not copy them. Each one is short enough to read on its own, and it links back when the long form already exists.

| File | Job |
| --- | --- |
| `README.md` | What this is, the stack, local setup, and links |
| `ARCHITECTURE.md` | Production diagram, responsibilities, flows, and implemented versus simulated versus still to introduce |
| `DECISIONS.md` | Technical and architectural decisions, and why this stack |
| `ASSUMPTIONS.md` | Business assumptions already recorded in the context files |
| `LIMITATIONS.md` | Known limits of this implementation |
| `TESTING.md` | Why these layers, what they cover, how to run them, how CI runs them |
| `DEPLOYMENT.md` | Steps required before a real production deploy. Not performed |
| `AI_USAGE.md` | Short prefill only |
| `docs/seed-overview.md` | Customers, coupons, and the product edges |

`docs/architecture.md` stays the engineering context. `ARCHITECTURE.md` is the reviewer diagram. Say that in the first paragraph of `ARCHITECTURE.md` and link the engineering file.

## Implementation

Write only the facts already in `docs/project-overview.md`, `docs/architecture.md`, `docs/code-standards.md`, `docs/progress-tracker.md`, `docs/catalog-products.md`, `package.json`, `.env.example`, `docker-compose.yml`, and `packages/data/prisma/seed.ts`. Do not add a product rule, a rate, a status, or a command that those files do not state. Do not decide the refund-counter question. Do not invent a GitHub URL, a cloud vendor, or an AI transcript.

### README.md

Replace the current two-line README.

Open with Desk Supply as the shop name and this repo as the Orders module. Customers and products already exist. A shopper browses in `GBP` or `EUR`, checks out with an existing email, and places an order in that customer's currency. Payment, email, FX, and VAT are simulated. There is no login. The all-orders list is open so each status can be exercised locally.

Stack, as a short table: Node.js 26, TypeScript, pnpm 9.15.0, Turborepo, Next.js and React on port 3000, NestJS API on 3001, NestJS worker on 3002, PostgreSQL 16, Prisma. Domain rules in `packages/domain`. FX and VAT stand-ins in `packages/simulated`. No auth package.

Setup, in this order:

1. Node 26, pnpm 9.15.0, and Docker.
2. `pnpm install`
3. Copy `.env.example` to `.env`. The URL is `postgresql://postgres:postgres@localhost:5432/ecommerce?schema=public`.
4. `pnpm db:up` — Postgres 16, host port 5432, database `ecommerce`.
5. `pnpm db:migrate`
6. `pnpm db:seed` — upserts customers, products, both FX directions, and both VAT rates. It does not insert orders. Running it again overwrites those seeded rows, including stock and the customer counters.
7. `pnpm dev` — starts web, API, and the worker.

Shop: `http://localhost:3000`. Say that the worker process is what expires an unpaid order and sends the confirmation, so those two behaviors need `pnpm dev` and do not need the browser to stay open. Point at `docs/seed-overview.md` for which email to use. Do not write a click-by-click pay and refund script.

Links, each with a one-line description: `ARCHITECTURE.md`, `DECISIONS.md`, `ASSUMPTIONS.md`, `LIMITATIONS.md`, `TESTING.md`, `DEPLOYMENT.md`, `AI_USAGE.md`, `docs/seed-overview.md`, `docs/catalog-products.md`.

Correct the test-command comment in `.env.example`. It still says `pnpm test` is domain and web only, and that `pnpm test:e2e:web` is smoke. Match the root scripts: `pnpm test` is domain, web, API, and worker unit tests and does not start Postgres. `pnpm test:integration`, `pnpm test:e2e`, and `pnpm test:e2e:web` are the Postgres and browser commands. Do not change the URL.

### ARCHITECTURE.md

One mermaid diagram of the production shape. Boxes and the prose under the diagram must cover main components, their jobs, and how data moves.

Production boxes:

- Browser.
- Web (Next.js). More than one instance. Calls the API over HTTP. No Prisma, no domain, no mailer.
- Access control in front of the open list and the mutation routes. Not built.
- API (NestJS). More than one instance. Browse, create, pay, refund, list, detail. Does not expire orders, does not send mail, and does not query FX or VAT.
- Worker (NestJS). More than one instance. Minute expiry sweep, minute email sweep, FX every 30 minutes, VAT once a day.
- Domain (`packages/domain`). Pricing, coupons, stock, status transitions. API and worker both call it.
- Postgres. Customers, products, orders, payment attempts, one email-outbox row per order, FX quotes, VAT rates. The outbox is the queue. There is no Redis.
- Payment provider, behind the pay command. Not built.
- FX and tax provider, behind the same source ports as `packages/simulated`. Not built.
- Mail sender, behind the mailer port. The outbox stays. Not built.

Flows to show: browser to web to API to domain to Postgres; worker to domain to Postgres; worker to the FX and tax provider and to the mail sender; API to the payment provider. Successful payment commits, then the API emits `order.paid` with the order id. Nothing listens. The worker finds a confirmed paid order from Postgres, so a missed event does not drop the mail. Refund emits `order.refunded` the same way.

Under the diagram, three short lists:

- Implemented locally: web, API, worker, domain, Postgres, the outbox, the rate rows, and the row locks (`FOR UPDATE SKIP LOCKED`) that make more than one API or worker safe.
- Simulated locally: FX and VAT in `packages/simulated` (`1 GBP = 1.17 EUR`, inverse `1 / 1.17` at decimal scale 10, GB VAT 20%, IE VAT 23%, or `429` / down). Payment is a success or failure command. Refund is a simulated full refund. The mailer logs `order-email` on each attempt in the worker console (about 30% fail; success includes the order id and recipient).
- Introduce before production: live FX and tax clients, a real mail sender, a payment provider, access control on the open list and mutations, and a host. Metrics and tracing wait until observability is chosen.

A failed rate refresh keeps the last stored number. Say that. Shopper requests read the stored rows and do not call the rate provider.

### DECISIONS.md

Decisions and the reason for each. Business assumptions go in `ASSUMPTIONS.md`, not here.

- Separate web, API, and worker processes. HTTP, expiry, email, and rate refresh are different workloads, and expiry and mail must not sit inside the shopper's request.
- Order rules live in `packages/domain`. The apps call them. They do not reimplement them.
- Business failures are `{ ok: false, code, message }`, mapped to HTTP at the controller. The domain does not throw HTTP exceptions.
- Postgres is the durable record. The email outbox is the queue. Redis is not added. A restart keeps the paid order, and the worker retries the confirmation from the row.
- Money is integer minor units. The FX rate is `Decimal(20, 10)` because `1 / 1.17` is not money. Each pricing step rounds half away from zero.
- FX and VAT are stored rows. The worker is the only process that queries them. One attempt per tick. A failure keeps the last number. There is no in-memory cache, in-tick retry, or circuit breaker. The seed is the first snapshot, so a fresh database can already price.
- Payment commits on its own. `order.paid` is an in-process log after that commit. The payment request writes no outbox row. The worker writes and sends the confirmation later, so mail cannot delay or undo a paid order.
- `expiresAt` is ten minutes after creation. Every worker claims due unpaid orders with `FOR UPDATE SKIP LOCKED`, up to 100 per minute. A paid order is not claimed. Pay is refused once `expiresAt` has passed, even before the cron runs. Expiry can land up to a minute late.
- The stock decrement and the order insert share one transaction. The decrement is conditional and runs in product-id order, so two creates cannot both reserve the last unit of a product that disallows oversell.
- The order `id` is the order number. There is no second sequence.
- `Customer.email` is indexed and not unique, because a duplicate email is a real case and checkout requires exactly one match.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. The product question is still open.
- Tests put the business rules in domain Vitest first. Integration on Postgres covers the races. Nest HTTP e2e covers status mapping. The shop uses React Testing Library for light checks and Playwright for browser flows. CI lints and tests. It does not deploy. The detail is `TESTING.md`.
- The shop UI is the existing Desk Supply screens. This module wires data into them.

Stack reasons, short: the brief asks for Node and TypeScript on the backend and React on the frontend, run locally, with no required cloud. Next.js is the existing shop. NestJS is the API and the worker so both can call the same domain. PostgreSQL 16 and Prisma give transactions and row locks. pnpm workspaces and Turborepo run the packages. class-validator lives in `packages/data` and checks HTTP bodies before the domain sees them.

### ASSUMPTIONS.md

State these. Do not add one that the context files do not already make.

- Orders are GB or IE, and GBP or EUR. Checkout uses the customer's stored `deliveryCountry` and `orderCurrency` and cannot change either.
- Browse currency is the shopper's choice until checkout matches exactly one customer. Then the order uses that customer's currency.
- Prices are ex-VAT minor units. Use the native price in the requested currency when it is stored. Convert from the other currency only when it is missing. A product with neither price is omitted and cannot be ordered.
- The catalog converts with the stored FX quote. Checkout reads stored FX and VAT. A missing VAT rate blocks checkout. A missing FX quote blocks create-order only when a line needs that conversion.
- On create, the order stores the FX rate used (null when no line was converted), the VAT percent, and the minor-unit totals. Later rate refreshes do not change that order.
- Coupons apply in the order sent, each on the remaining ex-VAT amount of matching lines. A null category matches every line. A product category of lighting, stationery, storage, or none is discounted only by a null-category coupon. VAT is applied once, per line, after every coupon.
- The email must match exactly one customer, case-sensitive. Zero or more than one stops the order.
- A line may exceed `inStock` only when `allowSellingWhenOutOfStock` is true. Creating an order decrements stock, including below zero for an oversell product. A failed payment keeps the reservation. Unpaid expiry puts it back and increments `abandonedOrdersCount`. Successful payment keeps the decrement and increments `completedOrdersCount`.
- A full refund of a confirmed, paid order sets both statuses to `refunded` and restocks. It does not change either customer counter until that question is decided.
- Partial refunds, login, customer management, and product management are out of scope.
- The confirmation email uses the order snapshot. The screen does not send it. A failed delivery leaves the order paid.
- The all-orders list has no access check. That is a local choice, not a production access model.

### LIMITATIONS.md

- No login. `/orders`, pay, and refund are open on the local API. A production deploy has to put access control in front of them first.
- No real payment, email, FX, or tax provider, and no cloud deploy.
- No partial refund.
- Email delivery is a log line. The screen does not show email status.
- Expiry can be up to a minute after the deadline.
- Two writers can disagree on a rate row's `lastOutcome` for one moment. The last good number stays.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. That adjustment is undecided. Do not propose one in this file.
- `react/set-state-in-effect` is off in `apps/web`. The shop effects restore the cart, price lines, load the catalog, look up a customer, quote an order, and drop coupons that no longer match. Rewriting them would change when those values appear. Leave the rule off.
- The GitHub link is how the work is handed over. This repo does not publish that link.

### TESTING.md

Open with the reason: the important order rules and the races, not a coverage percentage.

Layers, each with where it lives and what it proves:

- Domain Vitest, fake ports, `packages/domain/tests/`. Pricing, catalog, create failures, pay, refund, expiry, email, and rate refresh.
- API and worker integration, real Prisma, database `ecommerce_test`. Last-unit stock, overlapping refund, pay versus expiry, expiry restock, email left `pending` then sent. `pnpm test:db:prepare` creates that database, migrates, and seeds. It does not touch the `ecommerce` database.
- Nest HTTP e2e, Vitest and Supertest, `apps/api/tests/e2e/` and `apps/worker/tests/e2e/`. Status codes and `{ code, message }`.
- Web Vitest and React Testing Library, `apps/web/tests/`. Helpers and light component logic. Accessible queries and user-event.
- Playwright, repo-root `e2e/`. Smoke plus place order, pay success, pay failure then retry, refund, list Pay now, unknown and ambiguous email, Caoimhe's euro order, the converted cable, stacked coupons, and the stock edges. One Chromium worker, desktop, ports 3100 and 3101. The worker process is not started. Browser tests do not re-check cron timing.

Commands, matching `package.json`:

- `pnpm test` — domain, web, API, and worker unit tests. No Postgres.
- `pnpm test:integration` — API and worker integration.
- `pnpm test:e2e` — Nest HTTP e2e.
- `pnpm test:e2e:web` — prepare, build web and API, Playwright. Install browsers once with `pnpm exec playwright install chromium`.
- `pnpm lint` — `oxlint --type-aware`, after `pnpm build`.

CI, three workflows and no deploy:

- A push to a branch other than `main` runs build, lint, and unit tests (`.github/workflows/ci-push.yml`).
- A pull request into `main`, and a direct push to `main` whose commit is not already on a pull request, also run integration, Nest HTTP e2e, and Playwright (`.github/workflows/ci-main.yml`).
- Playwright can be started by hand (`.github/workflows/e2e.yml`).
- No path filters.

Refund tests assert both customer counters stay unchanged.

### DEPLOYMENT.md

State that none of these steps are done in this assessment. Point at `ARCHITECTURE.md` for the diagram. List the steps, without naming a cloud vendor and without adding config for one:

- Replace `packages/simulated` with a live FX and tax client behind the same source ports. Keep the worker's 30-minute FX refresh and daily VAT refresh, and keep the last good row on failure.
- Replace the log mailer with a real sender. Keep the outbox, the failed-then-retry behavior, and the rule that a send failure does not change a paid order.
- Replace the shopper's success or failure command with a payment provider. Keep the paid-order transaction and the after-commit `order.paid` log.
- Add access control in front of the all-orders list, pay, and refund before those routes are exposed.
- Run more than one API instance and more than one worker. The row locks are what make the sweeps safe.
- Put secrets, including the database URL, in the host environment. `.env` is local only.
- Add metrics and tracing when an observability choice exists. There is not one yet.
- CI already builds and tests. It does not deploy. A deploy job is a later change, not part of this repo.

### AI_USAGE.md

Use this text and nothing more:

```markdown
# AI usage

Cursor agents did the spec-driven development for this repository.

Product behavior is written down before code. The context files in `docs/` and the unit specs in `docs/feature-specs/` are that record. Agents read them before a change, and a behavior change updates the matching file.

`AGENTS.md` tells an agent which files to read and when to update them. `docs/code-standards.md` is the implementation constraint: where rules live, how failures are returned, and how tests are laid out.

Representative prompts and chat excerpts are not in this file yet.
```

Do not add prompts, chat links, or a claim about which lines a model wrote. Unit 15 fills the examples.

### docs/seed-overview.md

Customers, from `packages/data/prisma/seed.ts`:

| Id | Name | Email | Country | Currency | Coupons |
| --- | --- | --- | --- | --- | --- |
| `cust-gb` | GB shopper | `ada@example.com` | GB | GBP | `FURN10` 10% furniture; `ALL15` 15% every product; `GONE20` 20% electronics, expired |
| `cust-ie` | IE shopper | `caoimhe@example.com` | IE | EUR | `ELEC5` 5% electronics |
| `cust-dup-a` | Duplicate shopper A | `dup@example.com` | GB | GBP | none |
| `cust-dup-b` | Duplicate shopper B | `dup@example.com` | IE | EUR | none |

Say that `dup@example.com` matches two customers, so checkout stops. An unknown email stops too. VAT is 20% for GB and 23% for IE. A lighting, stationery, or storage line, and a product with no category, take a discount only from a coupon with no category (`ALL15`).

Product edges. Do not copy the full catalog. Link `docs/catalog-products.md` (54 seeded, 53 priced, 20 per page).

| Id | Name | Why it is seeded |
| --- | --- | --- |
| `gbp-lamp` | Desk lamp | GBP only. An EUR browse converts it |
| `eur-cable` | Charging cable | EUR only. A GBP browse converts it |
| `unpriced` | Unpriced sample | Neither price. The catalog omits it |
| `oversell-clip` | Cable clip | Stock 0, selling when out of stock allowed, no category |
| `sold-out-chair` | Spare chair | Stock 0, selling when out of stock refused |
| `last-unit` | Last notebook | One unit, so two orders cannot both reserve it |
| `floor-uplight` | Floor uplight | Lighting, GBP only, stock 0 |
| `binder-clips` | Binder clip tin | Stationery, EUR only, stock 0, selling when out of stock allowed |

One sentence: `pnpm dev` starts the worker, which expires unpaid orders and sends the confirmation. Re-seeding upserts customers, products, and rates, and does not insert orders.

### Keep the reviewer files current

Add one sentence to `AGENTS.md` under Application Building Context: a change to setup, seed data, the production shape, a technical decision, a business assumption, a limitation, the test layers, or the production steps updates the matching root file and `docs/seed-overview.md` in that same change. Name the files.

Add the same mapping to `docs/ai-workflow-rules.md` under Keeping Docs in Sync:

- Setup, stack, or how to run the app → `README.md`
- Production diagram, or implemented versus simulated → `ARCHITECTURE.md`
- A technical decision or a technology reason → `DECISIONS.md`
- A business assumption → `ASSUMPTIONS.md`
- A known limitation → `LIMITATIONS.md`
- Test layers, scenarios, or commands → `TESTING.md`
- What production still needs → `DEPLOYMENT.md`
- Seeded customers, coupons, or the reviewer product edges → `docs/seed-overview.md`
- The full product table → `docs/catalog-products.md`

`AI_USAGE.md` stays the prefill until unit 15. Update it in this unit only if a path named in the prefill changes.

Do not add these files to the six-file read list. They are updated when the matching behavior changes. They are not a second copy of the context.

### Planner

Update the unit 14 row so its "what it builds" matches this spec. Append unit 15. Do not write `15-fill-ai-usage.md`.

| # | Unit | What it builds | Depends on | Spec |
| --- | --- | --- | --- | --- |
| 15 | Fill AI usage | Expand `AI_USAGE.md` with how AI supported planning, research, implementation, and review, plus a few representative prompts or chat excerpts. No full history and no personal data. | 14 | missing |

In the assessment-coverage notes, say unit 14 writes the reviewer files and the AI prefill, and unit 15 adds the examples.

## Dependencies

None. Documentation only. No new package.

## Out of scope

- Application code, schema, tests, and shop UI
- Editing `ASSESMENT.md`, or renaming it
- Deciding whether a refund changes `completedOrdersCount` or `abandonedOrdersCount`
- Representative AI prompts, chat links, or transcripts
- Writing the unit 15 spec
- A GitHub remote, a deploy, a cloud vendor, or a hosting config
- Copying `docs/project-overview.md`, `docs/architecture.md`, or `docs/code-standards.md` into the reviewer files
- A click-by-click demo script

## Decisions

- The brief stays `ASSESMENT.md`. The write-up is separate root files plus `docs/seed-overview.md`, linked from the README. One combined assessment file would hide the brief and mix engineering context with the reviewer pages.
- Business assumptions are `ASSUMPTIONS.md`, not a section of `DECISIONS.md`.
- The production diagram is `ARCHITECTURE.md`. `docs/architecture.md` stays the engineering context, so the two files do not get merged.
- The README owns setup. The other files link to it instead of repeating the command list. `TESTING.md` still lists the test commands, because that is the test deliverable.
- `docs/seed-overview.md` lists every customer and coupon and only the product rows that exist to exercise a rule. The full catalog stays `docs/catalog-products.md`.
- `AI_USAGE.md` is a short prefill. Examples are unit 15, so this unit does not invent dialogue.
- `AGENTS.md` and `docs/ai-workflow-rules.md` gain an update rule for these files. They do not join the six-file read list.

## Open questions

- A full refund still does not change `completedOrdersCount` or `abandonedOrdersCount`. The write-up says so. It does not choose an adjustment.
- Representative AI examples wait for unit 15.

## Verify when done

- [ ] `README.md` states the stack, the setup commands in the order above, the three ports, and links to every reviewer file and to `docs/seed-overview.md`
- [ ] `ARCHITECTURE.md` has one production diagram with components, responsibilities, and data flows, plus implemented, simulated, and still-to-introduce
- [ ] `DECISIONS.md` gives a reason for each decision and does not contain the business-assumption list
- [ ] `ASSUMPTIONS.md` and `LIMITATIONS.md` leave the refund counters undecided
- [ ] `TESTING.md` names the five test layers, the commands, and the three workflows, and it does not claim a coverage percentage
- [ ] `DEPLOYMENT.md` lists the production steps and does not add a vendor or a deploy config
- [ ] `AI_USAGE.md` is the prefill above and has no invented prompt
- [ ] `docs/seed-overview.md` matches the four customers, their coupons, and the eight product edges, and it links the full catalog
- [ ] `AGENTS.md` and `docs/ai-workflow-rules.md` name which reviewer file to update
- [ ] The planner has unit 15 with Spec `missing`, and `15-fill-ai-usage.md` does not exist
- [ ] `ASSESMENT.md` is unchanged
- [ ] No application source file changed
- [ ] `.env.example` test comment matches `package.json`
- [ ] No TypeScript errors: N/A
- [ ] No console errors: N/A
- [ ] Responsive at mobile and desktop: N/A
- [ ] Project build: N/A
