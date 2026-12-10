# Loadify Implementation Blueprint — Pakistan-First

This pack is the implementation source of truth for the existing 20–30% developed React Native + Expo app and its evolution into a full-stack logistics platform.

## Locked product decisions
- Initial geography: Pakistan first, then expand.
- Initial service: local truck delivery and scheduled jobs.
- Payments: cash and online payments.
- Mobile: one Expo app with customer and driver roles.
- Web: build the business portal alongside the backend; include secure platform-admin tools.
- Backend: NestJS, PostgreSQL, Prisma.
- Infra: Docker, pnpm workspaces, Turborepo, CI/CD.
- Quality: >=80% overall line and branch coverage; >=90% target for critical-path logic.
- Preserve existing mobile design and working behavior; audit before editing.

## Start here
1. Back up/commit the repository.
2. Add or merge `CLAUDE.md`, `GEMINI.md`, and `.cursor/rules/loadify.mdc` into the repository root, preserving useful existing rules.
3. Give your chosen agent `prompts/00_MASTER_AUDIT.md`. It is read-only.
4. Review `IMPLEMENTATION-AUDIT.md` and `IMPLEMENTATION-PLAN.md` produced by the agent.
5. Implement one phase at a time using the matching prompt in `prompts/phases/`.
6. Require the completion report described in `docs/ENGINEERING_STANDARDS.md`.
7. Close Partial/Pending security gaps using [docs/PARTIAL_PENDING_ROADMAP.md](docs/PARTIAL_PENDING_ROADMAP.md) (Waves A–F).

## Phase sequence
P00 Audit; P01 Foundation/CI; P02 Monorepo/API skeleton; P03 Identity/organizations/driver verification; P04 vehicles/service areas/cargo; P05 shipment creation/pricing/scheduling; P06 matching/offers/counter-offers; P07 booking lifecycle/notifications; P08 tracking/proof of delivery; P09 cash/online payments/ledger/payouts; P10 business portal/dispatch/bulk jobs; P11 AI assistant; P12 support/admin/disputes/analytics; P13 hardening/Pakistan pilot; P14 internationalization/country expansion.

Do not run all prompts in one agent session. Each phase must be reviewed, tested and merged before starting dependent phases.

## Important
This is a blueprint, not proof that code or integrations already exist. Provider choices, payment availability, licensing, tax, insurance and operational obligations must be validated for Pakistan and for each future country. Never hardcode legal assumptions.
