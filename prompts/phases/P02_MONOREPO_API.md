# P02 — Monorepo, NestJS API, Web and Worker Skeleton

Use with `prompts/01_MASTER_PHASE.md`. Read all relevant docs first and implement only this phase.

Scope: migrate safely to pnpm workspaces + Turborepo and introduce apps/mobile, apps/web, apps/api, apps/worker plus shared contracts/config packages. Preserve current Expo source and UI. Add NestJS health endpoints, Swagger/OpenAPI, Prisma, PostgreSQL connection, Next.js portal shell and worker shell.
Acceptance: mobile still builds/runs; API health and readiness work; web loads; worker starts; package graph and scripts documented; OpenAPI generated; no duplicated business logic in shared package.
Migration: inspect current repo before moving files. Use small moves and update imports/config. Add initial Prisma migration only for infrastructure-level schema if needed; do not model all domain entities prematurely.
Security: no public admin data; health endpoint exposes no secrets; CORS allowlist per environment; env validation; rate-limit placeholder/config plan.
Tests: workspace install/build; API health e2e; Prisma connection integration; web smoke test; mobile regression smoke.
CI/deploy: build separate API/worker/web images; mobile remains Expo build pipeline. Add staging deployment only after environment/secrets are defined.

## Required final report
- Changed files and behavior preserved.
- Schema migrations and staging/production application instructions.
- Authorization/security controls and negative tests.
- Exact commands run and actual outcomes.
- Measured line/branch coverage and any gap against thresholds.
- Manual QA checklist, monitoring/feature flags, deployment/rollback notes.
- Known gaps and next phase. Do not claim unrun checks passed.
