# P04 — Vehicle Catalogue, Fleet and Cargo Compatibility

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: configurable vehicle categories and specifications, driver/fleet vehicle registration, capacity/dimensions/payload, vehicle document expiry, cargo profile, service-area eligibility and availability calendar foundation.
Acceptance: customers see only supported vehicle classes; incompatible cargo/vehicle combinations are blocked or require explicit review; driver can select an approved active vehicle; documents have expiry states; vehicle/service-area rules are not hardcoded across screens.
Migration: Vehicle, VehicleCategory/config, VehicleDocument, CargoProfile, ServiceArea and relevant joins. Seed initial Pakistan pilot configuration through versioned seed scripts, not one-off production edits.
Security: only owner/org members can manage vehicles; verification overrides audited; uploads private; prevent client from marking vehicle approved.
Tests: capacity/compatibility rules, ownership isolation, expired documents, service-area boundaries and API validation.
CI/deploy: migration/seed tested against empty and upgrade DB; admin-only configuration documented.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
