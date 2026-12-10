# Prompt 01 — Implement One Approved Loadify Phase

Read `README.md`, the agent-specific instructions and the relevant `docs/` files. Implement only this approved phase:

[PASTE PHASE NAME AND ACCEPTANCE CRITERIA HERE]

## Constraints
- Inspect current code before editing and preserve working features and existing UI.
- Do not expand scope into later phases.
- Follow existing architecture unless the approved phase explicitly changes it.
- Implement the complete vertical slice: UI, API, authorization, persistence, validation, errors, tests, logging and docs.
- Do not use fake production success responses or simulated production integrations.
- Keep secrets in environment/secret management and update `.env.example` with placeholders only.
- Add Prisma migrations for schema changes and explain deployment/rollback considerations.
- Add unit, integration and e2e tests appropriate to risk. Include negative authorization and failure-path tests.
- Verify idempotency, concurrency and tenant isolation wherever relevant.
- Update feature matrix and docs.

## Required workflow
1. Summarize current implementation and proposed file changes.
2. Implement the smallest safe set of changes.
3. Run formatter, lint, typecheck, relevant tests, coverage and build for affected apps.
4. Fix failures introduced by your changes.
5. Report changed files, migration/env changes, commands and actual results, measured coverage, manual QA steps, known gaps and next phase.

Do not claim completion when required tests are failing or were not run. If a blocker exists, stop and report it instead of hiding it with mocks.
