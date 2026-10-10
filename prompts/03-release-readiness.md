# Prompt 03 — Loadify Release Readiness Gate

Evaluate whether the current build is ready for a controlled pilot in [COUNTRY/CITY]. Do not mark items complete without evidence.

Check:
- feature acceptance criteria and no mocked production-critical flows
- iOS and Android builds, permissions and background location behavior
- customer and driver critical journeys
- authentication, authorization and cross-tenant isolation
- driver/vehicle verification and expiry handling
- booking state machine, concurrent offer acceptance and idempotency
- payment authorization/capture/refund/reconciliation in provider test mode
- pickup/delivery evidence, cancellation, no-show, reassignment and dispute
- privacy, data retention, location visibility and upload security
- database migrations, backup/restore and rollback/forward-fix plan
- observability, dashboards, alerts, queue retry/dead-letter handling
- load/performance test results and known limits
- 80% overall coverage gate and critical-path coverage
- legal/insurance/tax/payment review and support operations for the target market
- app store metadata, privacy declarations, terms, support contacts and accessibility

Output a release scorecard: `ready`, `blocked`, or `not applicable` with evidence and owner for every item. Clearly distinguish engineering readiness from legal/operational approval. If blocked, provide a prioritized remediation list.
