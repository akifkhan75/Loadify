# Operations, Deployment and Release

## Environments
- Local development
- CI test
- Shared staging
- Production per region/environment as justified

Never use production customer data in local/test environments. Secrets must be supplied through environment/secret management, not committed.

## Docker
Provide:
- API image
- Worker image
- Web image
- Docker Compose for local Postgres, Redis, API, worker and web
- Health checks and graceful shutdown
- Non-root runtime users where possible
- Multi-stage builds and pinned base images
Mobile development usually runs through Expo tooling rather than being served as a production Docker container.

## Database
- Managed PostgreSQL for production.
- Automated backups and point-in-time recovery.
- Test restore procedure regularly.
- Migration review, staging validation and rollback/forward-fix plan.
- Use connection pooling appropriate to deployment environment.
- Add indexes based on query plans; evaluate PostGIS for geospatial needs.
- Keep migrations backward-compatible where old and new app versions may coexist.

## Observability
Structured logs should include timestamp, level, service, environment, requestId/correlationId, actor ID where safe, organization ID where safe, operation and outcome. Do not log secrets, OTPs, raw identity documents, card data or full location trails.

Metrics:
- API latency/error rate
- database connection saturation/slow queries
- queue lag/retries/dead-letter count
- matching time and requests without offers
- WebSocket connections/reconnects
- push delivery rate
- payment success/failure and reconciliation mismatch
- booking cancellation/no-show and on-time pickup/delivery
- crash-free mobile sessions

Alerts:
- API unavailable or elevated 5xx
- queue backlog or worker failure
- database saturation/backup failure
- payment/webhook processing failures
- unusual auth abuse
- tracking updates stale during active trips
- sudden changes in cancellation/dispute rates

## Reliability
- Timeouts for all external calls.
- Bounded retries with exponential backoff and jitter.
- Circuit breaking where appropriate.
- Idempotent workers and dead-letter queues.
- Graceful degradation: booking details remain accessible if maps or AI are down; manual booking must work without AI.
- Clear degraded-mode UI when GPS, push, payment or routing provider is unavailable.

## Release gates
- All required CI checks pass.
- Security review for auth, tenancy, payment, location and uploads.
- Database backup and recovery validated.
- Staging smoke test on iOS, Android and web.
- Test notifications, payment provider test mode, refund and webhook replay.
- Support playbooks and incident contacts available.
- Terms, privacy notice, cancellation/refund policy and verification policy reviewed for the launch jurisdiction.
- Feature flags and kill switches prepared.
- Rollback plan and post-release monitoring owner assigned.
