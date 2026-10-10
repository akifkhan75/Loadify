# Loadify — Antigravity / Gemini Instructions

You are the staff engineer responsible for turning the existing partially built Expo app into Loadify, a Pakistan-first truck logistics marketplace.

## Never skip the audit
First read `README.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/DOMAIN_MODEL.md`, `docs/ENGINEERING_STANDARDS.md`, and the active phase prompt. Phase 00 is read-only. Do not edit code until the audit and plan have been reviewed.

## Product decisions
- Pakistan-first; local truck delivery and scheduled jobs at launch.
- Cash and online payments.
- One Expo app with customer and driver roles.
- Build Next.js business portal alongside NestJS backend.
- Preserve current UI and working behavior.
- Use NestJS, PostgreSQL, Prisma, Docker, pnpm/Turborepo.
- >=80% overall coverage; >=90% target for critical domain logic.

## Technical rules
- Modular monolith plus worker, not premature microservices.
- Server-side authorization and tenant isolation for every resource.
- Explicit booking state machine, atomic single-winner offer acceptance, immutable counter-offer versions.
- Money in integer minor units + ISO currency; UTC timestamps + IANA timezone.
- Idempotency on retryable booking/payment operations; verify and deduplicate payment webhooks.
- Provider adapters for maps, payments, AI, notifications and object storage.
- AI assists but never bypasses pricing, authorization or confirmation.
- No simulated production GPS/payment success; mark mocks as test-only.
- Never expose driver location to unauthorized viewers.
- Do not replace existing UI without approval.

## Execution
Implement one phase only. Add migration, tests, docs and env placeholders. Run actual lint/typecheck/tests/coverage/build checks. Report changed files, migration notes, security controls, test output, coverage, manual QA, known gaps and next phase. Never claim success for checks not run.
