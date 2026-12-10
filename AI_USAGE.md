# AI usage

Cursor agents did the spec-driven development for this repository.

Product behavior is written down before code. The context files in `docs/` and the unit specs in `docs/feature-specs/` are that record. Agents read them before a change, and a behavior change updates the matching file.

`AGENTS.md` tells an agent which files to read and when to update them. `docs/code-standards.md` is the implementation constraint: where rules live, how failures are returned, and how tests are laid out.

Representative prompts and chat excerpts are not in this file yet.
