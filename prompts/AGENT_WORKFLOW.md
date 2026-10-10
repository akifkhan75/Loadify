# Recommended workflow across Cursor, Claude Code and Antigravity

Keep `docs/` and the agent rules in version control as the shared source of truth.

- **Claude Opus/Thinking:** architecture, audit interpretation, threat modeling, critical code review.
- **Gemini Pro in Antigravity:** implementation iterations, wiring UI/API, tests and debugging.
- **Cursor:** repository-aware multi-file changes, targeted refactors, test generation and fixes.
- Any model can perform any task; treat these as workflow suggestions, not capability limits.

Do not let multiple agents modify the same branch/files concurrently. Give each task bounded scope, review diffs, run checks, and merge sequentially. Never trust a model's claim that tests passed without command output.
