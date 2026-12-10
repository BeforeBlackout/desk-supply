# Unit 13: CI (GitHub Actions)

## Goal

One Oxlint setup covers the monorepo, and GitHub Actions runs it. A push to any branch other than `main` builds, lints, and runs unit tests. A pull request into `main`, and a direct push to `main`, also run Postgres integration, Nest HTTP e2e, and Playwright. Playwright can be started by hand. Nothing is deployed.

## Design

No product UI.

Oxlint is the only linter. The share is a root `oxlint.config.ts` that nested configs extend. There is no `packages/oxlint-config` and no ESLint config package. Web drops `eslint` and `eslint-config-next`.

Lint is type-aware for the whole repo. `typescript/no-floating-promises` is an error. `typescript/no-explicit-any` stays off. Categories `correctness` and `suspicious` are errors. Style, pedantic, nursery, and restriction stay off. The Unicorn plugin stays off. Prettier stays a local format script on the API and worker. It is not a CI step.

`no-console` is off if the enabled categories include it. The worker must log `order-email`, and the API must log `order.refunded`.

Plugins `eslint`, `typescript`, and `oxc` are on at the root. `apps/web` adds `react` and `nextjs` in a nested config, with Next's root directory set to `apps/web`. That config turns `react/react-in-jsx-scope` off because the app uses the automatic JSX runtime. `react/set-state-in-effect` is off there for the open question below. The Vitest plugin applies only to `**/*.test.ts`. Playwright files in `e2e/` keep the base rules and do not use the Vitest plugin.

`options.typeAware` is not set inside a nested config. The root command passes `--type-aware`. That flag is legal on the root of a run. Nested configs that set the option make a repo-wide run fail.

Ignores cover generated output: `dist`, `.next`, `out`, `build`, `coverage`, `.turbo`, `playwright-report`, `test-results`, and `next-env.d.ts`. `node_modules` stays ignored.

Actions use Node 26 (the local development runtime) and pnpm 9.15.0 (`packageManager`). Install with `pnpm install --frozen-lockfile`. Runners are `ubuntu-latest`.

Postgres in CI is the existing `pnpm test:db:prepare` path: Docker Compose, database `ecommerce_test`, URL from the committed `.env.test`. Do not add a service container and do not change that script unless Compose cannot run on the runner. Each database job starts its own Postgres.

Playwright stays one Chromium desktop project, `workers: 1`, ports 3100 and 3101, worker process not started. `CI=true` on Actions already turns on `forbidOnly`. Leave `retries: 0`.

## Implementation

### Oxlint

Add `oxlint` and `oxlint-tsgolint` to the root devDependencies, at the versions the API and worker already use (`oxlint` `^1.58.0`, `oxlint-tsgolint` `^7.0.2001`).

Root script:

```json
"lint": "oxlint --type-aware"
```

Remove the `lint` scripts from `apps/web`, `apps/api`, and `apps/worker`. Remove the `lint` task from `turbo.json`. Lint is one root command, not a per-package Turbo task. `pnpm build` still goes through Turbo.

Replace `apps/api/.oxlintrc.json` and `apps/worker/.oxlintrc.json` with nested configs that extend the root. Move `no-explicit-any` off and `no-floating-promises` error into the root config so every package has them. Keep `env.node` for the API, worker, and packages. The web nested config uses the browser env plus React and Next.

Delete `apps/web/eslint.config.mjs`. Remove `eslint` and `eslint-config-next` from `apps/web`.

`pnpm lint` expects dependencies to be built first, because type-aware rules read workspace `.d.ts` files. CI runs `pnpm build` before `pnpm lint`. A local check is the same order.

Make `pnpm lint` exit 0. Fix findings in place. A fix must not change order, payment, stock, email, or catalog behavior. If a finding cannot be fixed without changing that behavior, stop on that rule and record it under Open questions. Do not turn a category off to get a green run. Generated files stay ignored. `typescript/no-explicit-any` and `no-console` are the only named rule exceptions.

### Unit test command

Widen the root `test` script so it also runs the API and worker unit Vitest configs. Those configs already exclude `tests/integration` and `tests/e2e` and set `passWithNoTests`. The command still does not start Postgres.

```json
"test": "turbo run test --filter=@e-commerce/domain --filter=@e-commerce/web --filter=api --filter=worker"
```

### Workflows

Each job that runs the setup action checks the repo out first with `actions/checkout@v4`. GitHub resolves `uses: ./.github/actions/setup` before any step inside that action, so checkout cannot live there. `.github/actions/setup/action.yml` installs pnpm 9.15.0, Node 26, and dependencies with `pnpm install --frozen-lockfile`. Cache the pnpm store.

Three workflow files:

| File | Trigger | Jobs |
| --- | --- | --- |
| `.github/workflows/ci-push.yml` | `push`, every branch except `main` | `check` |
| `.github/workflows/ci-main.yml` | `pull_request` targeting `main`, and `push` to `main` | `check`, `integration`, `http-e2e`, `playwright` |
| `.github/workflows/e2e.yml` | `workflow_dispatch` | `playwright` |

`ci-push.yml` does not run on tags. A `branches-ignore` list of `main`, with no `tags` filter, does that.

On `ci-main.yml`, a `push` to `main` skips the four jobs when `github.sha` is already attached to a pull request. Use `GET /repos/{owner}/{repo}/commits/{sha}/pulls` with `GITHUB_TOKEN` and `pull-requests: read`. A pull request event always runs the jobs. A direct push of a commit that belongs to no pull request runs them. This covers merge, squash, and rebase: the resulting commit is attached to the pull request, so the suite does not run a second time. A cherry-pick of a commit that is already on a pull request also skips. That is acceptable.

Concurrency group is the workflow name plus the ref. `cancel-in-progress` is true.

Permissions are `contents: read`. `ci-main.yml` also has `pull-requests: read`.

`check` (no Postgres):

1. Checkout, then the setup action.
2. `pnpm build`.
3. `pnpm lint`.
4. `pnpm test`.

`integration`:

1. Checkout, then the setup action.
2. `pnpm build` so Prisma generate has run before the seed.
3. `pnpm test:integration`.

`http-e2e`:

1. Checkout, then the setup action.
2. `pnpm build`.
3. `pnpm test:e2e`.

`playwright` on `ci-main.yml` and on `e2e.yml`:

1. Checkout, then the setup action.
2. `pnpm build`.
3. `pnpm exec playwright install --with-deps chromium`.
4. `pnpm test:e2e:web`.

Do not start the worker. Do not add a deploy job, an artifact upload, or a path filter. Do not call the branch-protection API. The four job names on `ci-main.yml` are the checks to require on `main` when protection is configured by hand.

### Context docs

These files were updated with this spec. If implementation changes a detail below, update them again:

- `docs/code-standards.md` — `pnpm test` includes the API and worker unit suites. `pnpm lint` is root `oxlint --type-aware` after `pnpm build`. The CI bullet describes the three workflows, and it no longer says path filters or deploy.
- `docs/architecture.md` — drop the open line that a CI deploy target is still waiting.
- `docs/ai-workflow-rules.md` — unit 13 does not deploy and does not path-filter.
- `docs/feature-specs/build-planner.md` — the unit 13 row and the assessment lines that still say path filters and deploy.

## Dependencies

- `oxlint` and `oxlint-tsgolint` at the repo root (already present on the API and worker)
- GitHub-hosted Ubuntu runners with Docker, so the existing Compose prepare script can run
- `pnpm/action-setup` and `actions/setup-node`
- Playwright's Chromium install on the two workflows that run `pnpm test:e2e:web`

No new application runtime dependency.

## Out of scope

- A deploy host, a hosting workflow, or uploading build output as a release artifact
- Path filters and a per-package job matrix
- Prettier, or any format check, in CI
- ESLint, including keeping `eslint-config-next` beside Oxlint
- A shared config package
- Changing branch protection from the workflow
- Starting the worker during Playwright
- Running integration, Nest HTTP e2e, or Playwright on the branch-push workflow
- Product behavior changes in shop, API, worker, or domain rules
- The assessment write-up (unit 14)

## Decisions

- Oxlint replaces ESLint. The API and worker already use it, and Next has a native Oxlint plugin, so one tool can cover web and the Nest apps.
- The shared config is the root file plus `extends`. A workspace package would only re-export that file.
- Type-aware lint stays on, including `no-floating-promises`, so CI builds before it lints.
- The rule set is correctness and suspicious. Style rules would churn the assessment code. `no-explicit-any` stays off, matching the Nest configs. `no-console` stays off because logging is required.
- `pnpm test` grows to the API and worker unit configs. Those suites do not need Postgres. Integration stays on the main gate.
- Branch pushes run the short job. The full gate runs on a pull request into `main`, and on a direct push to `main`. A push of a commit GitHub already ties to a pull request does not repeat it.
- The hand-started workflow runs Playwright only. Nest HTTP e2e is part of the main gate, not that button.
- Database jobs call `pnpm test:db:prepare` via the existing test scripts. Compose on the runner is the same path as local.
- The full gate is four jobs so a failure names the suite. Each database job has its own Postgres.
- No deploy. Cloud deployment is out of product scope, and there is no host. No path filters. The repo is one assessment app, and a filter can skip a package whose tests live elsewhere.

## Open questions

- `react/set-state-in-effect` is off in `apps/web/oxlint.config.ts`. The findings are synchronous state updates in effects that restore the cart from localStorage, price cart lines, load the catalog, look up the checkout customer, quote the order, drop coupons that no longer match, close the empty-cart confirm, and close the drawer when the page changes. Moving those updates would change when prices, the quote, or the stored cart appear. The rule stays recorded here instead of being fixed by rewriting those flows.

## Verify when done

- [ ] `pnpm build` then `pnpm lint` exits 0 from a clean install
- [ ] `pnpm test` runs domain, web, API, and worker unit tests and does not start Postgres
- [ ] `apps/web` has no ESLint config and no `eslint` dependency
- [ ] API and worker no longer carry their own rule lists apart from extending the root
- [ ] A push to a non-`main` branch runs only `check` (build, lint, unit tests)
- [ ] A pull request into `main` runs `check`, `integration`, `http-e2e`, and `playwright`
- [ ] A direct push to `main` of a commit with no pull request runs those four jobs
- [ ] Pushing the merge result of a pull request does not run the four jobs again
- [ ] `workflow_dispatch` on `e2e.yml` runs Playwright and does not run lint, unit tests, integration, or Nest HTTP e2e
- [ ] Playwright in CI still uses ports 3100 and 3101, one Chromium worker, and does not start the worker process
- [ ] No workflow deploys or uploads a deploy artifact
- [ ] Context docs match this unit
- [ ] No TypeScript errors
- [ ] Project build passes
- [ ] Responsive check: N/A
