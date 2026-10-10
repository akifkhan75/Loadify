# Security, Privacy and Global Compliance

This is an engineering checklist, not legal advice. Requirements differ by country, cargo class, transport model and whether Loadify acts as broker, marketplace, carrier or payment intermediary. Obtain local legal, tax, insurance and payments advice before launch.

## Authentication and access
- Verify phone/email ownership; protect OTP endpoints with rate limits, cooldowns and abuse detection.
- Hash passwords with a modern password hashing algorithm if passwords are used.
- Rotate/revoke sessions; use short-lived access tokens and secure refresh-token handling.
- MFA for admins and ideally business admins.
- RBAC plus record-level relationship checks. Deny by default.
- Separate platform admin, support, finance and verification permissions.
- Require reason and audit entry for impersonation, refunds, verification overrides and account restrictions.

## Data protection
- Inventory personal, location, cargo, identity-document, financial and business data.
- Collect only data needed for service; define retention/deletion policies.
- Encrypt in transit and at rest; use a secrets manager.
- Private object buckets, short-lived signed URLs, content-type/size checks and malware scanning where appropriate.
- Redact PII, tokens, payment data and precise coordinates from logs and analytics.
- Location permission must be contextual and revocable. Track drivers only for operational purposes and explain when tracking starts/stops.
- Support access, correction, export and deletion workflows where legally required, with exceptions for financial/legal records.
- Review cross-border data transfer, data residency, processor agreements and breach notification obligations.

## Application security
- Validate inputs and uploads; use parameterized ORM queries and safe output handling.
- Rate limit authentication, offer creation, booking, payment and public tracking links.
- Protect against IDOR/BOLA by checking ownership on every resource.
- Verify payment/webhook signatures and timestamps.
- Use idempotency and replay protection.
- Add dependency, container and secret scanning; patch vulnerabilities.
- Threat-model account takeover, fake drivers, cargo theft, GPS spoofing, offer manipulation, refund fraud and insider abuse.
- Avoid logging request bodies by default for sensitive endpoints.

## Marketplace safety
- Verification status must be explicit: pending, approved, rejected, expired, suspended.
- Validate required licences, permits, vehicle registration and insurance for each operating jurisdiction and vehicle class.
- Establish prohibited/restricted cargo rules and escalation procedures.
- Define lost/damaged cargo, accidents, injury, harassment, theft and emergency workflows.
- Be transparent about insurance coverage; do not claim coverage unless policy and legal arrangements confirm it.
- Define cancellation, no-show, waiting time, damage claim and dispute policies before accepting live orders.

## Payments and finance
- Use a payment provider that supports the launch country and business model.
- Avoid storing card data; use provider-hosted/tokenized flows.
- Understand marketplace split payments, KYC/KYB, payout timing, reserves, refunds, chargebacks and money-transmission implications.
- Keep immutable transaction history and reconciliation reports.
- Do not launch stored-value wallets or credit terms until licensing, safeguarding and underwriting requirements are understood.

## Global readiness
For every launch country, configure and review:
- Supported service areas and vehicle classes.
- Currency, minor-unit precision, tax/invoice requirements and pricing display.
- Units (km/mi, kg/lb), date formats, language and timezone.
- Driver/carrier eligibility, transport licences, cargo restrictions and insurance.
- Payment methods, payout rails, identity checks and chargeback rules.
- Privacy notice, terms, consumer rights, cancellation/refund policy and support availability.
- Accessibility and localization.
