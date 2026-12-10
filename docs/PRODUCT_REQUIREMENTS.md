# Loadify Product Requirements — Pakistan-First

## Product promise
A trusted, transparent way for people and businesses to book suitable trucks for local goods movement, either now or at a scheduled time. Drivers and transport companies receive qualified jobs and can manage their work. The same platform can later support intercity and enterprise freight.

## MVP scope (launch blockers)
### Customer
- Phone-based sign-up/login with verified contact and secure session lifecycle.
- Manual booking: pickup, destination, optional notes, cargo type, approximate dimensions/weight, item count, photos, contact and loading requirements.
- Vehicle choice informed by payload, dimensions and vehicle class.
- Book now or schedule later with clear local timezone display.
- Fare estimate and breakdown; no hidden or unapproved fees.
- View offers including driver/carrier, verified status, vehicle, rating where available, fare, ETA and offer expiry.
- Accept one offer; review final terms; cancel according to policy.
- Booking timeline, tracking during the operational window, pickup/delivery confirmation, receipts and rating.
- AI assistant is helpful but optional; manual booking always works.

### Driver
- Profile and verification status; vehicle registration and required documents.
- Online/offline toggle only when eligibility requirements are met.
- Incoming request details: route, distance estimate, vehicle/cargo requirements, schedule, price/earnings basis and expiry.
- Accept/reject; counter-propose time for eligible scheduled jobs.
- Upcoming/current/past bookings, navigation handoff, pickup/delivery evidence, cancellation reason, earnings and payout status.
- Availability, location and notification permissions with clear explanations.

### Business portal (build alongside backend)
- Business registration and organization membership.
- Shipment create/list/detail, filters, saved pickup/drop-off addresses, booking history.
- Team invites and role permissions; company data isolated from other companies.
- Bulk CSV upload and recurring templates can be phased after single booking is stable.
- Invoice/statement views and shipment exports when finance foundations are ready.
- Dispatcher/admin tools are role-restricted and audited.

### Platform operations
- Review driver/vehicle documents and expiry.
- Configure vehicle classes, service areas, rate cards, commissions and booking rules.
- Inspect booking timeline and support cases; cancel/reassign/refund only with permission and reason.
- Fraud/risk flags and audit logs; no unrestricted staff access to sensitive data.

## Marketplace and operations
- Matching eligibility includes vehicle class/capacity, driver verification, online status, service area and scheduling availability.
- Offers expire. If no offers arrive, tell the customer and provide retry/edit/cancel paths.
- Counter-offers preserve requested schedule and proposed schedule as separate values.
- Reassignment, driver cancellation, no-show, late pickup, failed pickup/delivery, damage and dispute have explicit flows.
- Only one offer may be accepted per booking.
- GPS data must show freshness; never label simulated movement as live tracking.

## Pakistan launch readiness
- Configure supported cities/service areas instead of assuming nationwide coverage.
- Phone normalization and OTP delivery must be tested with actual target networks/providers.
- Support PKR at launch but keep ISO currency model.
- Support Pakistan local timezone (Asia/Karachi) while persisting timestamps safely in UTC.
- Validate payment gateway coverage, settlement/payout support, cash workflow, tax/invoice requirements, transport/carrier obligations, insurance and consumer policies with qualified local advisors.
- Do not enable prohibited or high-risk cargo without an approved policy.
- Terms, privacy notice, cancellation/refund policy, support contacts and incident procedures must be ready before public launch.

## Post-MVP
- Multi-stop routes, saved cargo templates, bulk bookings, recurring shipments.
- Organization approvals, cost centres, purchase orders and contract rates.
- Carrier RFQs/tenders, preferred carriers, dispatch board, owned fleet and subcontractors.
- Public API, webhooks, ERP/WMS integrations, SSO and SLA reporting.
- Photo-assisted cargo classification, document OCR, support summaries and ETA anomaly suggestions.
- Intercity, long-haul and cross-border freight only after operational/legal capability is validated.
