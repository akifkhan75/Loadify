# P05 — Shipment Creation, Scheduling and Pricing

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: manual shipment flow with pickup, destination, optional stops if current UX supports them, cargo description, item count, approximate dimensions/weight, contact/instructions, vehicle class, photos, now/later scheduling, saved places if feasible, and server-authoritative fare quotes.
Acceptance: shipment persists; validation errors are clear; scheduled time respects Asia/Karachi display and UTC persistence; quote contains transparent components, currency and expiry; server recalculates before booking; manual flow works if AI is unavailable.
Migration: Shipment, ShipmentStop, PriceQuote, pricing/rate-card config and saved locations where approved. Add indexes and immutable pricing snapshot fields. Backfill existing booking data only if it maps safely.
Security: verify geocoded place selection server-side where applicable; validate uploads; never trust client fare, currency, route distance or organization ID; prevent mass assignment.
Tests: unit pricing and rounding, timezone/DST-safe conversions, invalid location/cargo, duplicate idempotent request, quote expiry, ownership/tenant isolation.
CI/deploy: run migrations in staging; seed sandbox rates; pricing config reviewed before pilot. Do not expose an unverified quote as guaranteed final fare.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
