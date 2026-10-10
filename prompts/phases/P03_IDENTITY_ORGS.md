# P03 — Identity, Roles, Organizations and Driver Verification

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: secure authentication/session lifecycle, customer and driver profiles, organization/membership foundation for B2B, role/permission checks, driver and vehicle verification submission/review status, audit log for privileged actions.
Acceptance: user can authenticate and revoke session; customer and driver role flows coexist in one app; business members only see their organization; driver cannot accept jobs before required verification; expired/rejected documents show actionable status; privileged actions record actor/reason.
Migration: introduce User, Session/refresh token if required, Organization, Membership, DriverProfile, VerificationDocument, AuditLog; create reviewed Prisma migrations and indexes. Backfill existing local/mock identities only through an explicit development migration plan.
Security: password/OTP/session protections, rate limits, secure mobile token storage, server-side authorization, signed private document URLs, file size/type validation, no PII in logs. Choose auth delivery provider only after target-country delivery validation.
Tests: auth unit/integration/e2e; role escalation denial; cross-organization access denial; expired verification; session revocation; upload access tests.
CI/deploy: migration tested in CI/staging; secrets supplied by secret manager; verification workflow manually tested before enabling live driver supply.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
