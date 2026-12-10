# P07 — Booking State Machine, Cancellation and Notifications

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: normalize lifecycle and transition rules; customer/driver status views; cancellations, no-show, driver cancellation, reassignment-required, failed pickup/delivery; transactional outbox; push notification adapter and delivery history.
Acceptance: only allowed transitions succeed; every transition records actor/time/reason; retry does not duplicate transitions/notifications; customers and drivers see consistent authoritative status; notification failure does not corrupt booking state.
Migration: BookingStatus enum/state history, OutboxEvent, Notification/DeliveryAttempt, cancellation reason and policy snapshot. Plan compatibility for current app versions.
Security: only related parties and authorized support/admin can transition; cancellation fee/refund preview based on policy; staff override audited.
Tests: full state-transition matrix, unauthorized transition, duplicate command, outbox retry, notification provider timeout and cancellation edge cases.
CI/deploy: worker deployed separately; queue health/lag alerts; notification provider sandbox verified; feature flags and rollback/forward-fix notes.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
