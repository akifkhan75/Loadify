# Partial & Pending Closure Roadmap

Multi-wave roadmap to close Partial and Pending gaps from the Oct 2026 implementation/security audit. Sequence is **security/observability before product depth**. Expo migration and optional IP allowlisting are deferred to Wave F.

**Audit snapshot:** 8 Fully / 11 Partial / 18 Pending.

```mermaid
flowchart LR
  waveA[WaveA_Foundation]
  waveB[WaveB_AuthHardening]
  waveC[WaveC_UploadsStorage]
  waveD[WaveD_ContractsAuthz]
  waveE[WaveE_IdentityMFA]
  waveF[WaveF_ProvidersScale]
  waveA --> waveB --> waveC --> waveD --> waveE --> waveF
```

---

## Inventory by status

### Partial (close gaps)

| Item | Current | Target |
|------|---------|--------|
| RBAC fine-grained | Role + OrgRole enums, coarse `@Roles` | Permission matrix + guard |
| Device/session mgmt | Session model + cleanup cron | Populate device/IP; list/revoke APIs |
| Audit logs | Mutable `AuditLog` on some admin paths | Broader coverage; append-only policy |
| Input validation | Pipe + auth DTOs only | DTOs on all mutating controllers |
| CSP | Helmet defaults | Explicit API + Next CSP |
| XSS | Helmet + React escape | CSP + no sensitive tokens in XSS-reachable storage |
| SSRF | Loose URL regex | Host allowlist + private-IP block |
| API versioning | Manual `v1/` paths | Nest `enableVersioning` or document path strategy |
| Rate limiting | Global 100/min | Auth/payment stricter; Redis store when Redis lands |
| Idempotency | Payment/webhook dedupe only | `Idempotency-Key` + `IdempotencyRecord` |
| Health checks | Liveness `{status:OK}` | DB (+ Redis) readiness |

### Pending (build)

OAuth Google/Apple · HTTP-only cookies (+ CSRF when used) · Account lockout · MFA/TOTP · IP allowlisting (optional) · Output serialization · CSRF (cookie path) · File upload MIME/size/virus hook · Secure object storage · Secrets manager / boot validation · Request IDs · Structured logging (Pino) · Brute-force controls · Password reset · Email/phone verification · Signed download URLs · Dependency vulnerability scanning in CI

### Related product gaps (from domain audit)

Mock AI · synthetic payments · in-memory worker queue · bare RN (docs say Expo) · thin web/mobile tests · no coverage thresholds

---

## Wave A — Foundation (Phase 1 docs debt)

**Goal:** Observability + CI quality floor without changing product UX.

| Work | Primary files |
|------|----------------|
| Pino JSON logging + PII redact paths | `apps/api/src/common/logging/`; wire in `apps/api/src/main.ts` |
| Request/correlation ID middleware; echo in `HttpExceptionFilter` | `apps/api/src/common/middleware/request-id.middleware.ts` |
| Boot-time env validation (fail if weak JWT/webhook secrets in prod) | Env schema; `apps/api/.env.example`, `.env.example` |
| Remove hardcoded secret fallbacks | `apps/api/src/payments/payments.service.ts`, JWT module config |
| Health readiness (Prisma ping) | `apps/api/src/app.controller.ts` |
| CI: `--frozen-lockfile`, `test:cov` thresholds (≥80%), e2e job, `pnpm audit` | `.github/workflows/ci.yml`, `apps/api/vitest.config.ts` |

**Exit:** Structured logs with `requestId`; CI fails on coverage/audit; no default secrets in prod path.

**Closes:** Request IDs, Structured logging, Secrets (env validation), Health (readiness), Dependency scanning, CI coverage gap.

---

## Wave B — Auth hardening

**Goal:** Stop account takeover / token theft basics.

| Work | Primary files |
|------|----------------|
| Hash refresh tokens at rest; keep rotation + reuse detection | `apps/api/src/auth/auth.service.ts`, `Session` in schema |
| Populate `deviceInfo` / `ipAddress` on session create | Auth service + controller request metadata |
| `GET/DELETE /v1/auth/sessions` list/revoke | Auth controller/service |
| Failed-login counter + lockout window on `Account` | Schema migration + login path |
| Stricter `@Throttle` on `/v1/auth/*` | Auth controller / throttler overrides |
| Pin `argon2.argon2id` + documented memory/time costs | `auth.service.ts` |

**Exit:** Lockout + auth throttle e2e; sessions API; refresh tokens not plaintext.

**Closes:** Device/session, Account lockout, Brute-force, Rate limiting (auth slice), Argon2 residual gap.

---

## Wave C — Uploads & storage

**Goal:** Private evidence/docs with safe URL handling.

| Work | Primary files |
|------|----------------|
| Object storage adapter (S3-compatible; MinIO in Docker Compose) | `apps/api/src/storage/` |
| Presigned upload + signed download URLs (TTL) | Storage service; verifications/tracking PoD |
| Multipart validation: MIME allowlist, max size, virus-scan hook interface | Upload controller |
| SSRF: allowlist storage hosts; block link-local/metadata IPs | `verifications.service.ts`, vehicles |

**Exit:** No raw public URLs for private docs; SSRF tests; upload size/MIME rejected.

**Closes:** Secure object storage, Signed download URLs, File upload validation, SSRF.

---

## Wave D — Contracts, authz, idempotency

**Goal:** Server invariants match ENGINEERING_STANDARDS.

| Work | Primary files |
|------|----------------|
| DTOs for all mutating endpoints | Controllers under `apps/api/src/**` |
| `ClassSerializerInterceptor` + response DTOs / `@Exclude()` on password | Users/auth responses |
| `IdempotencyRecord` model + middleware for booking/offer/payment/refund | Schema + common interceptor |
| Permission catalog + `PermissionsGuard` | Replace coarse-only admin checks; wire OrgRole |
| Expand `AuditLog` writes; document immutability | Support/payments/auth sensitive paths |
| Document path `v1/` as canonical in OpenAPI | `main.ts` |
| Explicit CSP for Next portal | `apps/web` `next.config` headers |

**Exit:** Idempotency e2e; permission matrix tests; DTO coverage on mutating routes.

**Closes:** Input validation, Output serialization, Idempotency, RBAC, Audit, API versioning, CSP/XSS (web).

---

## Wave E — Identity completion

**Goal:** Admin MFA + ownership verification flows.

| Work | Primary files |
|------|----------------|
| TOTP enroll/verify for `ADMIN` | MFA module; Account fields |
| Password reset via mobile OTP (Pakistan-first; email later) | Auth endpoints + worker notification |
| Phone OTP verify on register/login elevate | Rate-limited OTP endpoints |
| Document Bearer CSRF posture; defer cookies unless portal requires | Security doc note |

**Exit:** Admin cannot hit privileged routes without MFA; reset/OTP e2e with rate limits.

**Closes:** MFA/TOTP, Password reset, Email/phone verification (phone-first), CSRF (documented N/A until cookies).

---

## Wave F — Providers & scale

**Goal:** Replace stubs; match architecture docs.

| Work | Primary files |
|------|----------------|
| Redis + BullMQ for worker | `apps/worker`, docker-compose |
| Real payment provider adapter behind interface | `payments.service.ts` |
| Real AI provider with schema validation (mock fallback) | `ai.service.ts` |
| OAuth Google + Apple for customers | Auth module + clients |
| Optional: HTTP-only cookies + CSRF for web admin | Web `api.ts`, auth controller |
| Optional: IP allowlisting for platform ADMIN | Guard + config |
| Expo migration decision (track separately) | Mobile app |
| OpenTelemetry + Sentry | API/worker bootstrap |
| Playwright web smoke + coverage gates | CI |

**Exit:** Pilot can run with real queues + test-mode payments; OAuth optional behind feature flag.

**Closes:** OAuth, Redis/BullMQ, cookies/CSRF (if chosen), IP allowlisting, product stubs, observability depth.

---

## Sequencing vs phase prompts

| Wave | Aligns with |
|------|-------------|
| A | P01 Foundation / Phase 1 ROADMAP |
| B–C | P03 Identity + P08 evidence security + P13 hardening |
| D | Cross-cutting invariants (always-on) |
| E | P03 / P12 admin |
| F | P09 payments, P11 AI, P13–P14, enterprise |

Do **not** start Wave F providers until Waves A–D exit criteria pass.

## Implementation status (2026-10-13)

Waves A–F scaffolding landed in-repo:
- A: Pino + request IDs, env validation, readiness health, CI audit/coverage/e2e hooks
- B: hashed refresh tokens, lockout, sessions API, auth throttle, argon2id options
- C: storage signed URLs, MIME/size validation + virus-scan hook, SSRF host checks, MinIO compose service
- D: DTOs, permissions guard, idempotency interceptor, ClassSerializer + UserEntity excludes, CSP headers
- E: MFA TOTP enroll/enable, password reset OTP, mobile verify OTP, CSRF Bearer doc
- F: BullMQ/Redis queue (in-memory fallback), payment/AI provider adapters, OAuth login endpoint, admin IP allowlist guard, OTel/Sentry hooks, Playwright smoke harness, Expo decision doc


---

## Out of scope (track elsewhere)

- Full Expo rewrite of bare RN
- Legal/compliance sign-off
- Choosing the specific Pakistan payment PSP (research gate before Wave F payments)

## CSRF posture (Bearer)

See [SECURITY_CSRF_BEARER.md](./SECURITY_CSRF_BEARER.md). Classic cookie CSRF does not apply until HTTP-only cookie auth is enabled (Wave F optional).
