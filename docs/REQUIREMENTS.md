# Functional Requirements and Acceptance Criteria

Priority labels: P0 = launch blocker, P1 = early growth, P2 = scale/enterprise expansion.

## Identity and organizations
- P0: phone/email authentication with OTP or secure password flow, session revocation, device/session management and account recovery.
- P0: roles for customer, driver, dispatcher, organization admin, support, finance and platform admin; least privilege.
- P0: driver and vehicle verification workflows with document expiry and manual review.
- P1: business organizations, invitations, branches, team membership, cost centres and approval limits.
- P1: optional MFA for business/admin users; SSO only when target enterprise needs it.

## Booking and shipment
- P0: manual booking and AI-assisted natural-language booking.
- P0: pickup, destination, optional stops, contacts, cargo category, item description, approximate dimensions/weight, handling needs, photos and instructions.
- P0: immediate and scheduled booking with timezone-aware date/time.
- P0: vehicle catalogue defined by capacity, payload, dimensions, body type and service area.
- P0: fare estimate with transparent components and expiry; server recalculates before commitment.
- P0: explicit lifecycle: draft → searching/quoting → offer selected → confirmed → driver en route → arrived → pickup confirmed → in transit → delivered; include cancellation, failure, dispute and reassignment paths.
- P0: idempotent booking creation; duplicate taps/retries do not create duplicate bookings.
- P0: customer can cancel under policy and see any fee/refund consequences before confirmation.
- P1: multi-stop route, saved places, templates, recurring bookings and bulk CSV import.
- P1: freight mode for pallet/load dimensions, loading equipment, dock access, declared value and special cargo requirements.
- P2: partial shipments, multi-leg, cross-border and multimodal workflows only when operational/legal capability exists.

## Offers and matching
- P0: eligible drivers see only requests matching vehicle, availability, service area and verification rules.
- P0: driver can accept, reject or propose an alternate time where allowed.
- P0: offers contain price, currency, terms, vehicle, expiry and status.
- P0: counter-offers preserve prior terms/history and require customer acceptance.
- P0: backend transaction/constraint guarantees at most one winning offer.
- P1: configurable matching waves, offer timeouts, fallback to broader radius and customer request edits.
- P1: carrier bids/RFQs for scheduled or larger shipments.
- P2: capacity calendars, lane preferences, contract rates and tendering.

## Tracking and proof
- P0: tracking states and last-location timestamp; do not imply simulated location is live.
- P0: background location permission UX, battery-conscious updates and tracking limited to relevant operational periods.
- P0: pickup/delivery OTP or equivalent recipient confirmation, timestamp, evidence photos and optional signature.
- P0: location access limited by role, booking relationship and time.
- P1: geofence arrival, ETA recalculation, stale GPS alerts, multi-stop progress and recipient tracking link.
- P1: offline driver actions queued safely and reconciled with server state.

## Payments and finance
- P0: payment provider adapter, payment intent/authorization, confirmation, refunds, reconciliation and webhook signature verification.
- P0: payment status distinct from booking status; immutable payment ledger entries.
- P0: currency-aware integer minor units; no floating-point money.
- P0: payout eligibility based on completed jobs, dispute/hold policy and provider status.
- P1: driver earnings statement, transporter commission statement, invoices, credit terms subject to underwriting, business billing.
- P1: payout schedules, reconciliation dashboard, chargeback and dispute evidence.
- P2: tax invoices and country-specific tax logic after jurisdictional review.

## Communications and support
- P0: push notifications for offers, booking state, schedule changes and safety-related events.
- P0: in-app support/contact and incident report.
- P1: masked calling/chat, templates, SMS/WhatsApp/email adapters and notification preferences.
- P1: dispute workflow with evidence, assigned owner, deadlines and outcome audit.
- P2: configurable SLA/escalation and enterprise account support.

## Business portal
- P1: shipment table, filters, status, tracking, team members, saved addresses, invoices/statements and CSV export.
- P1: multi-user accounts, roles, approvals, bulk booking and recurring templates.
- P1: dispatcher board assigning jobs to own fleet or marketplace carriers.
- P2: RFQs, contracts, rate cards, purchase orders, API keys, webhooks, SSO and audit exports.

## Admin and operations
- P0: manage users, drivers, vehicles, documents, bookings, disputes, refunds and support cases with RBAC.
- P0: reasoned actions and audit trail; sensitive actions require elevated permissions.
- P0: feature flags and country/service-area configuration.
- P1: fraud/risk queues, marketplace supply/demand dashboards, pricing configuration and manual reassignment.
- P1: organization/tenant support tooling that prevents cross-tenant data exposure.
- P2: configurable workflows, enterprise SLA dashboards and operational analytics.

## AI features
- P0: schema-constrained extraction of origin, destination, timing, cargo, quantity and likely vehicle class.
- P0: ask clarifying questions for ambiguous addresses, cargo or weight; never invent exact geocodes.
- P0: user must review parsed details before booking.
- P1: photo-assisted cargo classification, document extraction and support summarization with consent and validation.
- P1: ETA anomaly explanations and dispatcher recommendations.
- P2: demand forecasting and pricing recommendations only after sufficient quality data and fairness monitoring.

## Acceptance definition
A feature is done only when the full UI/API/database flow works, server authorization is enforced, failures and retries are handled, observability exists, documentation is updated, automated tests pass, and manual QA steps are recorded.
