# Testing and Quality Gates

## Coverage target
Minimum target: 80% line and branch coverage for maintained production application code. Critical domain logic should target 90%+ coverage. Coverage is a floor, not proof of correctness; meaningful assertions and negative cases are mandatory.

## Test layers
### Unit
Test pure functions and domain services: price calculation, vehicle eligibility, offer transitions, booking state machine, cancellation policy, permission policies, time-zone conversion, fee calculation, currency rounding and AI schema validation.

### Integration
Use a real isolated PostgreSQL test database for Prisma/repository tests. Verify constraints, transactions, tenant isolation, offer acceptance concurrency, idempotency, migrations, outbox processing and payment webhook handling. Use Redis in integration tests for queue behavior when practical.

### API/e2e
Use Supertest against a test NestJS app. Cover auth, authorization, booking, offer creation/counter/accept, cancellation, tracking access, proof of delivery, payment callbacks, organization boundaries and admin operations.

### Mobile
React Native Testing Library for forms, state transitions, loading/empty/error states, permission handling, offline/reconnect behavior and accessible interactions. Test critical flows on iOS and Android devices/simulators.

### Web
Playwright for business signup, creating a shipment, comparing offers, accepting, tracking, business bulk booking, invoice/report access and admin workflows.

### Contract and resilience
Validate OpenAPI contracts, provider adapter contracts, webhook signatures, retries, timeouts, duplicate events and queue dead-letter behavior.

## Mandatory high-risk tests
- User A cannot read or mutate User B's booking.
- Organization A cannot access Organization B's data, including nested reports, uploads, exports and websocket rooms.
- Two concurrent offer acceptance requests cannot both win.
- Expired/rejected offer cannot be accepted.
- Replayed payment webhook does not duplicate ledger entries.
- Duplicate idempotency key returns consistent result without duplicate shipment/payment.
- Client cannot set fare, role, verification or payment status.
- Invalid state transition is rejected.
- Currency/rounding and timezone edge cases are correct.
- Driver location is hidden when the viewer lacks active-booking authorization.
- Job retry cannot send duplicate payout/refund/notification without deduplication.
- Document URL expires and unauthorized user cannot download it.

## CI gate
On pull requests:
1. Install with frozen lockfile.
2. Format check.
3. ESLint.
4. Typecheck.
5. Unit tests.
6. Integration tests.
7. Coverage threshold.
8. E2E smoke tests for affected apps.
9. Production build.
10. Dependency/secret scan.
11. Prisma migration validation.
No merging with failed required checks or unreviewed destructive migrations.

## Coverage reporting
Publish per-package coverage artifacts. Ensure generated code and files excluded from coverage are explicitly documented. Do not exclude domain services, guards or controllers merely to raise the reported percentage.
