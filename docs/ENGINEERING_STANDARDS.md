# Engineering Standards, Security, Tests and CI

## Coverage
- Minimum 80% line AND branch coverage for maintained production code.
- Target 90%+ for authorization, tenant isolation, state transitions, pricing, offer acceptance, payments, refunds and ledger.
- Coverage exclusions must be narrow, justified and reviewed. Do not exclude controllers/guards/domain logic just to pass.

## Test layers
- Unit: state machine, price calculation, eligibility, cancellation, time-zone rules, money rounding, permissions, AI output schema.
- Integration: PostgreSQL constraints/transactions, Prisma repositories, migrations, idempotency, outbox, queue retry.
- API/e2e: auth, organization boundaries, create shipment, quote, offers, counter-offer, accept, cancel, tracking access, delivery proof, payment callbacks.
- Mobile: form validation, role flows, loading/empty/error/offline/permission states, reconnect.
- Web: business signup, create shipment, bulk import, shipment tracking, invoices, admin verification.
- Security: IDOR/BOLA, concurrent offer acceptance, webhook replay, price tampering, unauthorized location, file access.
- Resilience: provider timeouts, duplicate events, retries, queue dead letters and unavailable AI/maps.

## CI pull request gate
1. Frozen-lockfile install.
2. Format check and ESLint.
3. Typecheck all affected workspaces.
4. Unit tests.
5. Integration tests with isolated PostgreSQL/Redis.
6. Coverage threshold.
7. API/web/mobile E2E smoke tests appropriate to change.
8. Production builds.
9. Prisma migration validation.
10. Dependency and secret scans.
11. Publish test and coverage artifacts.
No merge if required checks fail.

## Security baseline
- Rate limit OTP, auth, booking, offer, payment and public tracking endpoints.
- Verify provider webhook signatures and replay windows.
- Never trust client-supplied fare, role, verification, organization or payment status.
- Use private object storage, expiring signed URLs and upload validation.
- Keep tokens, OTPs, identity documents, payment secrets and full GPS trails out of logs.
- MFA for privileged/admin roles; audit sensitive actions.
- Encrypt traffic and use managed secrets.
- Limit location collection and access to operational need.
- Document retention, deletion/export, incident response and backup restoration.
- Threat-model fake drivers, cargo theft, GPS spoofing, refund abuse, account takeover and insider misuse.

## Observability
Pino JSON logs with request/correlation ID, service, environment, outcome and safe entity IDs. OpenTelemetry traces/metrics and Sentry/equivalent errors. Monitor API latency, DB saturation, queue lag, offer latency, no-offer rate, booking completion, stale GPS, payment failures and dispute spikes.
