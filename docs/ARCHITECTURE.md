# Loadify Architecture

## System shape
Start with a modular monolith API and independently deployable worker. Avoid microservices until team ownership, scale or reliability evidence supports extraction.

## Monorepo target
```text
apps/
  mobile/      Expo React Native, customer/driver role journeys
  web/         Next.js business portal and platform administration
  api/         NestJS REST/OpenAPI + authorized WebSocket gateway
  worker/      queue consumers and scheduled jobs
packages/
  contracts/   shared schemas, enums and API contracts
  api-client/  generated/typed client
  config/      validated configuration
  eslint-config/
  tsconfig/
  utils/       pure utilities only
prisma/        schema and migration history (or one documented central location)
infra/docker/
docs/
prompts/
```

Audit first: if the existing repository structure differs, propose a safe migration and preserve working behavior.

## Technology
- Mobile: Expo + React Native + TypeScript. Keep current navigation/state/UI if sound. Expo Router is optional, not a forced rewrite.
- Web: Next.js App Router + TypeScript.
- Backend: NestJS, REST, OpenAPI, WebSockets.
- Database: PostgreSQL + Prisma; PostGIS for geospatial matching if justified.
- Async: Redis + BullMQ.
- Files: private S3-compatible storage and expiring signed URLs.
- Maps: provider adapter; evaluate routing, geocoding, truck restrictions, Pakistan coverage and cost.
- Payments: provider adapter; validate current Pakistan merchant/payout support and business model before selection.
- AI: provider adapter with schema validation, timeouts, budget controls and fallback.
- Logging/observability: Pino, OpenTelemetry, Sentry/equivalent.
- Quality: Jest/Supertest, React Native Testing Library, Playwright; Maestro optional.
- CI/CD: GitHub Actions, Docker builds, secret/dependency scanning, migrations, coverage gates.

## Backend modules
Identity/Auth; Organizations/Memberships; Driver/Carrier Verification; Fleet/Vehicles; Service Areas; Cargo; Shipments; Booking/Scheduling; Matching/Offers; Pricing/Rate Cards; Tracking/Proof of Delivery; Payments/Ledger; Payouts/Settlements; Notifications; Reviews; Support/Disputes; Business Contracts/RFQs; Integrations/Webhooks; Admin/Audit; Analytics; AI Assistance.

Each module owns its business logic and data access. Communicate via exported application services or domain events, not another module's tables.

## Reliability patterns
- Transactional outbox for important persisted events.
- Idempotent background jobs and webhook delivery.
- Explicit timeouts, bounded retry with backoff/jitter and dead-letter handling.
- WebSocket messages are notifications, not source of truth; clients refetch after reconnect.
- Graceful degradation: manual booking still works when AI is down; booking detail remains accessible when map provider is down.
- Keep all provider-specific models behind adapters.
