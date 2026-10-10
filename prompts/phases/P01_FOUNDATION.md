# P01 — Engineering Foundation and CI

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: establish repeatable engineering quality without changing product behavior.
Tasks: inspect existing scripts/tooling; standardize TypeScript strictness incrementally; configure ESLint/Prettier; env validation; safe error envelope; request/correlation IDs; Pino logging with redaction; test setup; coverage reports; GitHub Actions for frozen-lockfile install, lint, format, typecheck, tests and build; Docker Compose for PostgreSQL and Redis; health/readiness endpoints where backend exists.
Acceptance: clean setup documented; existing mobile app still launches; CI runs on PR; no secret values in repo/logs; coverage report is reproducible; local Postgres/Redis start predictably.
Migration: no business schema change expected. If package manager or scripts change, preserve lockfile correctness and document clean install.
Security: env schema rejects missing production secrets; redact Authorization, cookies, OTPs, payment fields and sensitive location payloads.
Tests: unit test env validation/error redaction; CI smoke test; existing tests pass; baseline coverage captured.
CI/deploy: add CI only; do not deploy new production services yet. Document Docker Compose and Expo local workflow.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
