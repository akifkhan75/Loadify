# P13 — Security, Performance and Pakistan Pilot

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: production readiness for selected Pakistan service area; load/performance tests, penetration-test remediation, backup/restore, monitoring, alerts, app-store readiness, support operations, legal/insurance/payment/tax review and controlled rollout.
Acceptance: release scorecard has evidence and owners; no unresolved critical security defects; backups restore successfully; payment/cash reconciliation tested; driver verification and incident workflows staffed; mobile builds tested on supported iOS/Android; feature flags and rollback plan work.
Migration: freeze schema changes where possible; any required migration has staged test and rollback/forward-fix plan. Validate indexes/query plans and connection pooling.
Security: review auth, BOLA, tenant isolation, uploads, location, payments, admin access, secrets and retention. Run dependency/container/secret scans.
Tests: >=80% overall line/branch and >=90% target critical paths; critical E2E journeys; concurrency; resilience; load tests sized from pilot assumptions; backup restore test.
CI/deploy: production release only after engineering and separate local operational/legal approval. Start with limited geography/supply; monitor daily marketplace metrics and incident rates.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
