# Phase Gate Checklist

Every phase must include:
- [ ] Scope limited to approved phase.
- [ ] Existing UI and behavior preserved unless explicitly approved.
- [ ] Feature inventory updated (working/partial/mocked/missing).
- [ ] DB migration reviewed, tested and documented if schema changes.
- [ ] Server-side authorization and tenant checks added/tested where relevant.
- [ ] Unit, integration and e2e tests appropriate to risk.
- [ ] Overall coverage remains >=80% and critical paths target >=90%.
- [ ] Lint, format, typecheck and build pass.
- [ ] `.env.example`, API docs and runbooks updated.
- [ ] Loading, empty, error, retry and offline states considered.
- [ ] Logs and metrics added without sensitive data.
- [ ] Manual QA steps and known limitations reported.
- [ ] No secrets or production personal data committed.
