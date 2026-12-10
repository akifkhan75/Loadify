# P00 — Read-Only Repository Audit (Cursor / Claude / Antigravity)

You are the principal engineer. Audit Loadify before modifying code. The existing Expo React Native application is approximately 20–30% developed.

Read `README.md`, `CLAUDE.md` or `GEMINI.md`, and all relevant docs. Inspect package manifests, lockfile, Expo SDK, navigation, state, UI, API calls, mock data, backend/schema if present, environment, tests, CI and deployment.

## Absolute rule
READ-ONLY. Do not edit, delete, move, rename, reformat or generate project files. Run only safe inspection and existing checks.

## Report
1. Repository map and current architecture.
2. Screen-by-screen inventory; classify every feature as working/partial/mocked/missing/blocked.
3. Trace customer booking, AI/manual input, schedule, driver offers/counter-offers, confirmation, tracking, driver availability, bookings, earnings and profile UI → API → database/provider.
4. Build/test/lint/typecheck status with exact commands and observed outcomes.
5. Security risks: auth, session storage, tenant isolation, role checks, secrets, uploads, location, pricing/payment trust, webhooks.
6. UX gaps while preserving existing design.
7. Dependency and Expo SDK compatibility risks.
8. Data model and migration risks.
9. Phase plan P01–P14 with files likely touched, migration impact, tests, acceptance criteria and dependencies.
10. Open questions and top risks ranked by severity.

Create `IMPLEMENTATION-AUDIT.md` and `IMPLEMENTATION-PLAN.md` only if the user/agent environment explicitly allows creating audit artifacts; otherwise return them in the response. Do not implement until audit is reviewed.
