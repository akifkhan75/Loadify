# Master Phase Implementation Prompt

Implement ONLY the phase copied below. Read `README.md`, agent instructions, `docs/` relevant to the phase, `docs/PHASE_GATES.md`, and current code first.

PHASE: [PASTE PHASE PROMPT / ACCEPTANCE CRITERIA]

## Workflow
1. Inspect existing implementation and state which behavior will be preserved.
2. List intended files, data changes, migration plan, security controls and tests.
3. Implement the smallest safe vertical slice.
4. Add migration(s) if schema changes; never edit an applied migration.
5. Add tests including negative cases and failure paths.
6. Run format, lint, typecheck, unit/integration/e2e tests, coverage and builds.
7. Update feature inventory, docs, `.env.example`, API contracts and deployment notes.
8. Report exact changed files, commands/results, measured coverage, migration instructions, manual QA, limitations and next phase.

Do not silently expand scope, rewrite UI, invent provider capabilities, add production mocks, or claim tests passed without observed output. Stop and explain if a blocker prevents safe implementation.
