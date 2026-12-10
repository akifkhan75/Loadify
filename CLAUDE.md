# Loadify — Claude Code Project Instructions

## Mission and workflow
Build Loadify from the existing 20–30% developed Expo app into a dependable Pakistan-first logistics marketplace. Support local truck delivery and scheduled jobs, cash and online payments, a single role-based customer/driver mobile app, and a business web portal.

Read `README.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/DOMAIN_MODEL.md`, `docs/ENGINEERING_STANDARDS.md`, and the current phase prompt before coding. Audit first. Preserve working screens, navigation, styling and behavior unless a task explicitly authorizes a change. Do not perform a big-bang rewrite.

## Required process
1. Inspect repository, package manager, Expo SDK, navigation, state, screens, API calls, mock data, backend, schema, tests and deployment.
2. State the proposed plan and impacted files before a large change.
3. Implement only the approved phase and its acceptance criteria.
4. Add/update migrations, tests, environment examples, docs and feature inventory.
5. Run actual quality checks; report observed results without claiming unrun checks passed.

## Architecture
- TypeScript strict mode.
- pnpm workspaces + Turborepo after a safe audit/migration plan.
- `apps/mobile` Expo React Native; `apps/web` Next.js; `apps/api` NestJS; `apps/worker` background jobs.
- Shared packages for contracts/schemas, API client, lint config, TypeScript config and pure utilities.
- PostgreSQL + Prisma; evaluate PostGIS for proximity queries.
- Redis + BullMQ for offer expiry, scheduled dispatch, notifications, webhook delivery and other async jobs.
- REST/OpenAPI as the primary API; WebSockets for authorized live updates.
- Pino structured logs, OpenTelemetry, Sentry/equivalent, GitHub Actions, Docker Compose.
- Begin with a modular monolith and separate worker process, not microservices.

## Domain invariants
- Server authorizes every resource using actor role AND ownership/organization relationship.
- Client-supplied organization, role, fare, payment status, verification status and booking status are never trusted.
- Booking lifecycle is an explicit state machine.
- Offer acceptance is transactional and single-winner under concurrency.
- Counter-offers create immutable versions and preserve original requested time and terms.
- Money uses integer minor units and ISO currency code; never float arithmetic.
- Store instants in UTC; preserve IANA timezone for local scheduled-time semantics.
- Payment webhooks are signature-verified, replay-protected and idempotent.
- Booking/payment/refund operations use idempotency keys where retry can duplicate effects.
- AI output is untrusted; validate schema and domain constraints; AI cannot commit a booking, set a final price or approve a payment.
- Live location is visible only to authorized actors for the relevant operational window.
- Sensitive admin, verification, finance and dispute actions are audited.

## Pakistan-first, international-ready
- Do not hardcode PKR, city lists, tax rates, payment providers, date formats, units, phone rules or legal requirements throughout the codebase.
- Configure launch country, currency, service areas, vehicle catalog, pricing rules, payment methods and verification checklist.
- Confirm actual provider support and legal/operational requirements before enabling live money movement.
- Cash collection, cash reconciliation and driver settlement are distinct states; do not mark a cash job financially reconciled merely because the booking is delivered.

## Testing and quality
- Target >=80% line AND branch coverage for maintained production code; target >=90% on booking state machine, authorization, tenant isolation, pricing, offers, payments and ledger.
- Do not game coverage through broad exclusions. Document exclusions.
- Run format, lint, typecheck, unit, integration, e2e, coverage and build checks for affected apps.
- Test PostgreSQL transactions/constraints, concurrent offer acceptance, idempotency, payment webhook replay, cross-tenant access, timezone boundaries and location authorization.
- Never commit secrets, production data, tokens, OTPs or private keys.
- Update `.env.example` with placeholders whenever configuration changes.

## Definition of done
Feature works end-to-end from UI through API to persisted data; authorization, validation, errors, retries and observability exist; tests pass; migrations/docs are included; loading/empty/error/offline states are covered; manual QA is documented.
