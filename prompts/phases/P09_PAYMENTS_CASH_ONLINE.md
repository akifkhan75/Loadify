# P09 — Cash, Online Payments, Ledger and Payouts

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: payment-provider adapter selected after verifying Pakistan merchant support; online payment intent/status/webhooks/refunds; cash collection and reconciliation workflow; platform commission; transporter earnings/payout states; financial ledger and reconciliation view.
Acceptance: booking status and payment status are separate; cash job can be delivered but remains financially unreconciled until collection/remittance is recorded; online webhooks are verified/idempotent; refunds and provider references are auditable; money uses integer minor units and ISO currency; customer sees payment state and receipt.
Migration: Payment, Refund, LedgerEntry, Payout, CashCollection/Remittance or equivalent, reconciliation batch and idempotency/webhook records. Financial history is append-only; corrections use compensating entries, not destructive edits.
Security: never store raw card data; verify webhook signature/timestamp; idempotency for payment/refund; finance RBAC; no client-set payment state; review marketplace payout/KYC and legal implications before live funds.
Tests: payment success/failure, duplicate webhook, invalid signature, refund replay, cash discrepancy, commission/rounding, reconciliation mismatch and unauthorized finance action.
CI/deploy: use provider sandbox; verify refund and webhook replay before production. Obtain Pakistan legal/accounting/payment-provider sign-off; feature-flag online payments until approved.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
