# P12 — Support, Disputes, Reviews and Operations Admin

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: support cases, incident reports, lost/damaged cargo workflow, dispute evidence, review moderation, operational dashboards, fraud/risk queue and auditable admin actions.
Acceptance: user can report issue against a booking; authorized support can assign/update case; finance-only actions remain restricted; evidence remains private; resolution and reason are recorded; reviews are tied to eligible completed bookings and moderation rules.
Migration: SupportCase, Dispute, Incident, EvidenceReference, Review moderation fields, AdminAction/AuditLog. Retention rules documented.
Security: least-privilege roles; support cannot silently impersonate or alter finance records; reason required for overrides; downloads logged; PII redacted.
Tests: permission matrix, case lifecycle, evidence access, review eligibility, audit completeness and tenant isolation.
CI/deploy: staged admin role review; alerts for incident queues and dispute spikes; support runbook and escalation owner documented.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
