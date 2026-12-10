# AI Workflow Rules

Build one feature unit at a time from the context files. Read `docs/project-overview.md`, `docs/architecture.md`, `docs/ui-context.md`, `docs/code-standards.md`, this file, and `docs/progress-tracker.md` before changing behavior. Implement the current unit spec in `docs/feature-specs/`. Do not invent product behavior those files do not state.

## Scoping Rules

- Work on one feature unit at a time.
- Keep the change small enough to build and then walk through.
- A unit may touch the domain, the data package, and the API when that is one behavior. It does not take on a second behavior.
- A full refund does not change `completedOrdersCount` or `abandonedOrdersCount`. Do not adjust those counters on refund. Rates are the stored rows. The worker refreshes them from `packages/simulated`. A failed refresh keeps the last good value. Do not add an in-memory rate cache, an in-tick retry, or a circuit breaker.
- The testing approach is decided (unit 11). Add tests that match that pyramid when implementing; do not invent a second harness. Fuller Playwright flows are unit 12. GitHub Actions CI is unit 13. It does not deploy and it does not path-filter.
- Do not commit unless the user asks.

## When to Split Work

Split the step when it combines:

- A behavior change and a visual restyle of `apps/web`
- An API action and a worker sweep that are not the same use case
- Two unrelated routes, such as checkout and refund
- A decided rule and an open question from the context files

If the change cannot be built and walked through in one pass, split it.

## Handling Missing Requirements

- Follow the rule the context files already state.
- If a requirement is ambiguous, write the resolution into the relevant context file before implementing.
- If a requirement is missing, add it as an open question in `docs/progress-tracker.md` and stop that part of the work.
- Do not choose a behavior for an open question.

## Protected Files

Do not modify these unless the user explicitly asks:

- The Desk Supply look in `apps/web`: layout, colors, type, radius, and icons from `docs/ui-context.md`
- `docs/assets/`
- `.env` and any file of secrets
- Third-party code under `node_modules/`

Wiring an existing screen to live data is allowed. Keep the screen's structure and classes.

## Keeping Docs in Sync

Update the matching context file when a change alters:

- Architecture or package boundaries
- The storage model
- Code conventions
- Feature scope

Update the matching reviewer file in the same change:

- Setup, stack, or how to run the app → `README.md`
- Production diagram, or implemented versus simulated → `ARCHITECTURE.md`
- A technical decision or a technology reason → `DECISIONS.md`
- A business assumption → `ASSUMPTIONS.md`
- A known limitation → `LIMITATIONS.md`
- Test layers, scenarios, or commands → `TESTING.md`
- What production still needs → `DEPLOYMENT.md`
- Seeded customers, coupons, or the reviewer product edges → `docs/seed-overview.md`
- The full product table → `docs/catalog-products.md`

`AI_USAGE.md` stays the short prefill until unit 15. Update it only when a path named in that prefill changes.

Update `docs/progress-tracker.md` when a unit starts or finishes.

## Before Moving to the Next Unit

1. The current unit works end to end inside its spec.
2. No invariant in `docs/architecture.md` was broken.
3. `docs/progress-tracker.md` matches what shipped.
4. `pnpm build` passes.
5. A screen change was exercised in the browser. An API or worker change was called directly.
6. New or changed behavior has tests at the layer unit 11 assigns (domain first; integration/e2e when the change is persistence or HTTP).
