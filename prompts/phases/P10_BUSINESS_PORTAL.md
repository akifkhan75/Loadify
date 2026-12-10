# P10 — Business Portal, Bulk Shipments and Dispatch

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: Next.js business portal with organization onboarding, team membership, shipment list/detail/create, saved addresses, filters, shipment exports, basic dispatcher queue, bulk CSV import and recurring templates in a controlled order.
Acceptance: business can create and track jobs without consumer-only UI; organization data is isolated; CSV import validates rows and reports partial errors without duplicate jobs; recurring job creates idempotent scheduled instances; dispatch assignment is audited; portal is responsive/accessibility-aware.
Migration: OrganizationMembership roles/permissions, SavedLocation, ShipmentImportBatch/Row, RecurringTemplate and assignment records as required. Avoid schema duplication with mobile.
Security: server authorization on every page/API; CSV formula injection protection; exports scoped to organization; invite tokens expire; admin routes are separate and protected.
Tests: Playwright business journey; cross-tenant portal/API tests; CSV invalid/duplicate rows; recurring job idempotency; role/approval limits.
CI/deploy: web build and E2E smoke; stage behind auth; configure domain/TLS/headers; publish business portal support guide.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
