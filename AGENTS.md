## Application Building Context

Context files live in `docs/`. Feature units live in `docs/feature-specs/`.

Read the following files in order before implementing or making any architectural decision:

1. `docs/project-overview.md` — product definition, goals, features, and scope
2. `docs/architecture.md` — system structure, boundaries, storage model, and invariants
3. `docs/ui-context.md` — theme, colors, typography, and component conventions
4. `docs/code-standards.md` — implementation rules and conventions
5. `docs/ai-workflow-rules.md` — development workflow, scoping rules, and delivery approach
6. `docs/progress-tracker.md` — current phase, completed work, open questions, and next steps

Start from `docs/feature-specs/build-planner.md` (overall schema for every unit), then the unit spec for the current work.

Update `docs/progress-tracker.md` after each meaningful implementation change.

If implementation changes the architecture, scope, or standards documented in the context files, update the relevant file before continuing.

A change to setup, seed data, the production shape, a technical decision, a business assumption, a limitation, the test layers, or the production steps updates the matching root file in that same change: `README.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `ASSUMPTIONS.md`, `LIMITATIONS.md`, `TESTING.md`, `DEPLOYMENT.md`, and `docs/seed-overview.md`.
