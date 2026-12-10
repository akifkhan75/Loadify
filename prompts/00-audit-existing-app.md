# Prompt 00 — Audit Existing Loadify App (Read-Only First)

You are the principal engineer auditing Loadify. The app is approximately 20–30% developed in React Native/Expo. Read `README.md`, `CLAUDE.md` or `GEMINI.md`, `docs/ARCHITECTURE.md`, `docs/REQUIREMENTS.md` and `docs/ROADMAP.md`.

## Rules
- This is an audit only. Do not edit, delete, move, rename, reformat or regenerate project files.
- Do not assume UI means functionality exists. Trace every important flow to persistence and backend/provider behavior.
- Do not suggest a full rewrite by default. Preserve working UI and behavior.
- Run only safe read-only inspection commands and existing tests/builds. Report commands that cannot run.

## Deliverables
1. Repository map: apps, packages, navigation, state management, API layer, backend, database, tests and deployment.
2. Feature matrix for customer booking, AI/manual booking, schedule, offers/counter-offers, confirmation, tracking, driver online/offline, driver bookings, earnings, profile and verification. Mark each `working`, `partial`, `mocked`, `missing`, or `blocked`, with file evidence.
3. Trace each key flow UI → API → DB → external provider. Explicitly identify hardcoded data, fake tracking, local-only state and stubbed endpoints.
4. Security review: auth, token storage, permissions, role checks, tenant isolation, secrets, uploads, location access and unsafe endpoints.
5. Code quality report: TypeScript strictness, lint, formatting, dependency health, tests, coverage and build.
6. UX audit: loading/empty/error/offline states, accessibility, form validation and navigation consistency.
7. Architecture gap analysis against `docs/ARCHITECTURE.md`.
8. Prioritized risks: critical/high/medium/low with impact and recommended fix.
9. Phase plan in dependency order. For each phase list scope, files likely affected, migrations, tests, acceptance criteria and risks.
10. A list of questions that genuinely block implementation.

Do not implement until the audit report is complete. Finish with the exact commands and observed outcomes for build/tests; never claim a command passed if it was not run.
