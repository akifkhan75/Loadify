# Phased Roadmap

Phases are ordered by dependency, not fixed calendar estimates. Do not start all phases in parallel. Each phase ends with a demo, automated checks, and documented known gaps.

Gap-closure for Partial/Pending security and foundation items (logging, auth hardening, uploads, RBAC, MFA, providers) is tracked in [PARTIAL_PENDING_ROADMAP.md](./PARTIAL_PENDING_ROADMAP.md).

## Phase 0 — Repository audit and baseline
- Map screens, routes, navigation, state, APIs, models, mock data and current features.
- Identify working/partial/mocked/missing/blocked functionality.
- Run existing app on iOS/Android, capture screenshots and baseline build/test status.
- Inspect security, secrets, permissions, dependencies and architecture.
- Deliver architecture diagram, feature matrix, risk register and phase plan.
**Exit:** no destructive refactor has happened; team agrees what to preserve.

## Phase 1 — Engineering foundation
- Stabilize package manager and scripts.
- Configure strict TypeScript, ESLint, Prettier, lint-staged/Husky where useful.
- Add env validation, structured logging, request IDs and error conventions.
- Add CI for lint/typecheck/test/build.
- Docker Compose for Postgres/Redis and backend.
- Test harness and coverage reporting.
**Exit:** repeatable local setup and CI green.

## Phase 2 — Monorepo and backend skeleton
- Introduce pnpm + Turborepo only after audit confirms migration plan.
- Set up apps/mobile, apps/web, apps/api, apps/worker and shared contracts.
- NestJS modules, Swagger/OpenAPI, health endpoints, Prisma, PostgreSQL migrations.
- Authentication/session model and centralized authorization.
**Exit:** app can authenticate against API and persist data in local database.

## Phase 3 — Identity, drivers, vehicles and organizations
- Customer/driver profiles, verification workflow, vehicles and document expiry.
- Organization memberships and tenant authorization foundation.
- Admin review tools and audit log.
**Exit:** verified driver/vehicle eligibility and cross-tenant tests pass.

## Phase 4 — Shipment creation and pricing
- Manual booking, cargo details, stops, vehicle selection, schedule and timezone handling.
- Quote/pricing engine with configurable rate components.
- Saved locations and validation.
**Exit:** shipment persists and quote is reproducible/auditable.

## Phase 5 — Matching and offers
- Driver availability, eligibility, matching waves, offer expiry.
- Accept/reject/counter-offer and immutable offer versions.
- Atomic winner selection and idempotency.
**Exit:** concurrent acceptance tests prove one winner.

## Phase 6 — Booking lifecycle and notifications
- Booking state machine, cancellation, reassignment and exception states.
- Push notifications, event/outbox processing and user-visible history.
**Exit:** no critical journey depends on mock state.

## Phase 7 — Tracking and delivery proof
- Real location updates with background permission strategy.
- Authorized realtime channels, ETA, stale GPS handling, pickup/delivery OTP, photos/signature.
- Offline retry and reconciliation.
**Exit:** end-to-end test from driver assignment to proof of delivery.

## Phase 8 — Payments, payouts and disputes
- Payment provider abstraction, webhook verification, refunds, reconciliation and ledger.
- Earnings, commission, payout states and dispute holds.
**Exit:** test-mode payment/refund/replay scenarios pass; country provider selected.

## Phase 9 — Business portal and dispatch
- Organization/team roles, shipment dashboard, saved locations, CSV bulk upload, recurring jobs.
- Dispatcher board, company fleets and invoice/report basics.
**Exit:** pilot business can run repeated shipments without support intervention.

## Phase 10 — AI assistant and advanced marketplace
- Structured natural-language extraction, clarification questions, confidence thresholds and user review.
- AI fallback to manual booking; observability and cost limits.
- Carrier bidding/RFQs, rate cards and preferred carriers where validated by customers.
**Exit:** AI never bypasses server validation and manual booking works during provider outage.

## Phase 11 — Enterprise readiness
- API keys, webhooks, rate limits, API versioning, audit exports, approvals, contracts, SSO if needed.
- Multi-branch controls, custom reports, SLAs and integration pilots.
**Exit:** pilot enterprise integration has documented support and recovery procedures.

## Phase 12 — Launch hardening and country expansion
- Penetration/security testing, load testing, backup restore, monitoring/alerts, incident drills.
- App Store/Play Store release checks, accessibility, localization, support workflows and legal review.
- Launch in one market, monitor metrics, then expand region by region.
**Exit:** operational readiness signed off; no unsupported claims of worldwide availability.

## Do not defer these basics
Tenant isolation, state machine, idempotency, money/currency correctness, audit trail, verification, privacy, and test automation must be foundational—not "enterprise phase" add-ons.
