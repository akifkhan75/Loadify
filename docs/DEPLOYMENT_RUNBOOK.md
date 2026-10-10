# Deployment Runbook

## Local development
Use Docker Compose for PostgreSQL, Redis, API, worker and web where practical. Expo mobile app uses Expo development tooling and device/simulator workflow. Supply `.env` locally; never commit real secrets.

## Production topology (initial)
- Mobile builds distributed through Apple/Google stores.
- Next.js web portal on a managed web/container platform.
- NestJS API container behind TLS/load balancer.
- Worker container separate from API.
- Managed PostgreSQL with automated backups/PITR.
- Managed Redis.
- Private object storage.
- Secret manager, monitoring, alerts and centralized logs.
Choose hosting region/provider based on cost, latency, data obligations, operations and team competence.

## Database migration
1. Review migration and SQL generated.
2. Test on isolated DB and staging clone.
3. Confirm backward compatibility with currently deployed app versions.
4. Back up and confirm restore procedure for risky changes.
5. Apply migration as controlled release job, not concurrently from every API replica.
6. Verify health and key queries; document forward-fix/rollback limitations.

## Release gates
- CI green and coverage threshold met.
- iOS/Android builds and web/API/worker builds pass.
- Security review for auth, tenant isolation, payment, location and uploads.
- Payment provider test flows include success, failure, refund and webhook replay.
- Backup/restore test current.
- Monitoring and alert ownership defined.
- Support and incident playbooks ready.
- Pakistan operational/legal/insurance/payment review signed off.
- Feature flags and kill switches available.

## Incident response
Classify severity; protect users and funds first; disable unsafe feature via flag; preserve audit evidence; notify accountable operator; restore from known-good release or forward-fix; document timeline, root cause, impact and preventive tests. Never delete financial/audit evidence to hide an incident.
