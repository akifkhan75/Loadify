# API, Real-Time Events and Integrations

## API conventions
- Version public APIs (`/v1`).
- Use REST + OpenAPI as the primary integration contract.
- Validate all input at the edge and return consistent error envelopes with code, message, requestId and safe details.
- Use cursor pagination for high-volume event/booking lists.
- Add idempotency keys to booking creation, offer acceptance, payment initiation, refunds and other retry-sensitive commands.
- Use rate limits by IP, user, organization and sensitive action.
- Never expose internal stack traces or provider secrets.

## Initial endpoint families (illustrative)
- `POST /v1/auth/otp/request`, `POST /v1/auth/otp/verify`
- `GET/PATCH /v1/me`
- `POST /v1/organizations`, `GET /v1/organizations/:id/members`
- `POST /v1/drivers/verification-submissions`
- `POST /v1/vehicles`, `PATCH /v1/vehicles/:id`
- `POST /v1/shipments/quotes`
- `POST /v1/shipments`
- `GET /v1/shipments/:id`
- `POST /v1/shipments/:id/search`
- `GET /v1/shipments/:id/offers`
- `POST /v1/offers/:id/accept`
- `POST /v1/offers/:id/reject`
- `POST /v1/offers/:id/counter`
- `POST /v1/bookings/:id/cancel`
- `POST /v1/bookings/:id/pickup-proof`
- `POST /v1/bookings/:id/delivery-proof`
- `GET /v1/bookings/:id/tracking`
- `POST /v1/payments/intents`
- `POST /v1/webhooks/payments/:provider`
- `GET /v1/business/reports/shipments`
These are proposed contracts, not existing endpoints. Finalize DTOs and authorization per endpoint before implementation.

## WebSocket event families
Use authenticated, authorized rooms scoped to user, organization or active booking:
- `shipment.status_changed`
- `offer.created`, `offer.updated`, `offer.expired`, `offer.accepted`
- `booking.status_changed`
- `driver.location_updated`
- `tracking.eta_updated`
- `payment.status_changed`
- `notification.created`

WebSocket messages are hints, not the authoritative database. Clients must be able to reconnect and fetch current state. Include sequence/version IDs to detect missed updates. Never broadcast coordinates to a broad public room.

## Background jobs
- Offer expiry and matching waves.
- Scheduled booking dispatch and reminders.
- Push/SMS/email delivery.
- Webhook delivery with exponential backoff and dead-letter handling.
- Payment reconciliation and payout status sync.
- Document expiry reminders.
- Image/document processing.
- Stale GPS and late-arrival detection.
Every job must be idempotent, observable, retry-safe and bounded by timeouts.

## Webhook design
- HMAC signature with timestamp and replay window.
- Unique delivery ID; retries use same event ID.
- Exponential backoff, bounded retries, dead-letter state and manual replay.
- Tenant-scoped secret rotation and endpoint validation.
- Redact secrets and sensitive payload fields from logs.
- Provide event versioning and delivery history.

## Provider adapters
Define interfaces for:
- Maps/geocoding/routing
- Payments/refunds/payouts
- Push/email/SMS/WhatsApp
- AI extraction/classification
- File/object storage
- Identity/document verification
Do not let provider-specific types leak through domain entities. Evaluate availability, local coverage, terms, privacy, cost and failure behavior for each launch country.
