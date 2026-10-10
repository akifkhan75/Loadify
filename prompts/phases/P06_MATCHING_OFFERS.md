# P06 — Driver Matching, Offers and Counter-Offers

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: online/offline state, eligible driver matching, matching waves, driver request cards, accept/reject, scheduled-job counter-offer, expiry and customer offer comparison.
Acceptance: only verified eligible drivers receive requests; offer includes amount/currency/vehicle/schedule/expiry/terms; counter-offer preserves original requested time and adds an immutable version; user explicitly accepts final terms; at most one offer wins under concurrency; no-offer path is clear.
Migration: Booking/search state if required, Offer, OfferVersion, matching attempt/event, idempotency records and database constraints/indexes. Add transactional acceptance strategy and unique winner enforcement.
Security: server determines eligibility and fare authority; no accepting expired/rejected offers; rate-limit offer spam; tenant/driver ownership enforced; audit acceptance/counter actions.
Tests: concurrent accept race test with real PostgreSQL; expired offer; invalid vehicle; counter version history; retry/idempotency; driver visibility and tenant isolation.
CI/deploy: integration tests must use PostgreSQL, not mocks alone. Feature-flag matching rollout; monitor time-to-first-offer and no-offer rate.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
