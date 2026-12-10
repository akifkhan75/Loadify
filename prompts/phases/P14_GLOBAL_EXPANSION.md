# P14 — Country Configuration and International Expansion

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: make country-specific configuration explicit and safely enable a second market only after the launch gate is met.
Acceptance: currency, locale, timezone, units, service area, vehicle catalogue, payment method, pricing, document checklist, cargo restrictions, support and tax display are configured per country; one country's config cannot accidentally affect another; country can be disabled safely.
Migration: CountryConfig, CountryPaymentMethod, country/service-area pricing and versioned configuration if not already present. Backfill defaults to Pakistan only after review.
Security: country/tenant config is server-authoritative and audited; prevent users from bypassing country eligibility by changing client payloads.
Tests: config isolation, currency precision, timezone, country-specific eligibility and disabled-country behavior.
CI/deploy: staging tests for target country; provider/legal/insurance/tax/privacy sign-off; feature flag rollout; no public launch based solely on code readiness.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
