# Mobile: Expo migration decision (Wave F track)

**Current state:** `apps/mobile` is bare React Native 0.80.1 (CLI), not Expo. Docs/`README` historically say Expo.

**Decision (tracked, not blocking Waves A–E):**
- Keep bare RN for the near-term Pakistan pilot to avoid a big-bang rewrite.
- Revisit Expo (dev client / CNG) after Waves A–D exit criteria and a dedicated mobile migration spike.
- Continue reading `EXPO_PUBLIC_API_URL` for env compatibility until a rename PR is scheduled.
