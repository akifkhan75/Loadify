# Loadify Domain Model and Invariants

## Core entities
User; Session/RefreshToken; Organization; OrganizationMembership; DriverProfile; VerificationDocument; Vehicle; VehicleDocument; ServiceArea; VehicleCategory; CargoProfile; Shipment; ShipmentStop; PriceQuote; Booking; Offer; OfferVersion; TrackingPoint; ProofOfPickup; ProofOfDelivery; Payment; Refund; LedgerEntry; Payout; Invoice; Notification; Review; SupportCase; Dispute; AuditLog; IdempotencyRecord; OutboxEvent; WebhookEndpoint; WebhookDelivery; RateCard; CountryConfig.

## Separation
- Shipment = what must be moved and the requested stops/cargo.
- Booking = agreed service, carrier/driver/vehicle, schedule, price snapshot and policy snapshot.
- Offer = a carrier/driver's proposed commercial terms.
- Payment = provider transaction state.
- LedgerEntry = immutable internal record of financial movement.
- Payout = settlement due to a driver/carrier.
Do not combine these concepts in one table.

## Booking lifecycle
Suggested normalized states:
DRAFT → QUOTING/SEARCHING → OFFER_SELECTED → CONFIRMED → DRIVER_EN_ROUTE → DRIVER_ARRIVED → PICKUP_CONFIRMED → IN_TRANSIT → DELIVERED.
Exception/terminal states: CANCELLED, EXPIRED, NO_DRIVER_FOUND, FAILED_PICKUP, FAILED_DELIVERY, REASSIGNMENT_REQUIRED, DISPUTED.
Finalize names in one shared enum and transition map. Every transition records actor, timestamp, reason, prior/new state, correlation ID and relevant policy effects.

## Offer invariants
- Offer has amountMinor, currency, schedule proposal, vehicle/driver/carrier, terms, expiry and status.
- Counter-offer creates immutable OfferVersion; do not overwrite the prior proposed terms.
- Accepted terms are snapshotted into booking.
- Transaction/constraint prevents multiple winners.
- Expired/rejected/withdrawn offers cannot be accepted.
- Changes to route, cargo, time or vehicle can invalidate a quote/offer.

## Payment states are not booking states
Cash can be due, collected, disputed, reconciled or remitted. Online payment can be initiated, authorized, captured, failed, refunded or disputed. Booking delivered does not automatically mean payment reconciled or transporter payout completed.

## Money/time
Use integer minor units and ISO currency. Store UTC instants and preserve IANA timezone (Asia/Karachi for Pakistan-local scheduling). Do not use floating point for money or assume every currency has two decimal places.

## Tenant isolation
Every organization-owned object must have a verified organization relationship. Enforce server-side at every endpoint and query. Add negative tests across nested resources, exports, file URLs, reports, websocket rooms and admin/support roles.
