# P08 — Real-Time Tracking and Proof of Delivery

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: real driver location updates, authorized WebSocket rooms, location freshness and ETA, arrival states, pickup/delivery OTP or equivalent, timestamped photos and recipient confirmation. Design battery-conscious Expo background location behavior and permission education.
Acceptance: tracking starts/stops at defined operational states; UI shows last update and never fakes live movement; only active booking parties can view location; stale GPS is visible; delivery proof is immutable/audited; app recovers after disconnect.
Migration: TrackingPoint or location event store, ProofOfPickup, ProofOfDelivery, evidence metadata and retention policy. Avoid unbounded location retention; add indexes/retention strategy.
Security: explicit OS permission; server authorization per booking; minimize precision/retention; signed private evidence URLs; do not log coordinates; defend websocket room guessing.
Tests: location access denial, stale location, websocket reconnect/refetch, unauthorized viewer, proof tampering and duplicate POD submission.
CI/deploy: test physical iOS/Android devices; verify background behavior per platform; provider/map keys restricted; monitor stale GPS and crash rate.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
