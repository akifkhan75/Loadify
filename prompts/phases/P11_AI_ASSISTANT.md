# P11 — AI-Assisted Booking

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: integrate AI provider adapter to extract pickup, destination, cargo, timing, stops, and likely vehicle class from text; voice transcription may be added if supported and budgeted. User reviews all parsed fields before quote/booking.
Acceptance: output follows strict schema; ambiguous location/cargo prompts clarification; model cannot invent verified coordinates or final fare; manual booking works during AI outage; latency, failures and costs are measured; prompt injection in user text cannot bypass system rules.
Migration: optional AI request/audit metadata with minimal retention; do not store raw voice/transcript indefinitely without clear purpose/consent.
Security: secrets server-only; rate/cost limits; PII minimization; schema validation and allowlists; no direct model tool access to payment or booking mutation.
Tests: schema-invalid response, ambiguous address, provider timeout, prompt injection, cost limit, fallback to manual booking and locale variants.
CI/deploy: mocked provider only in automated tests; staging provider key in secret manager; feature flag and usage budget. Roll back by disabling AI without impacting manual flow.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
