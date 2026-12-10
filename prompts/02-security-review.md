# Prompt 02 — Loadify Security and Abuse Review

Perform a defensive security review of the current repository and implementation. Do not exploit production systems or access data outside the test environment. Do not make changes until findings and fixes are proposed.

Prioritize:
- broken object-level authorization and cross-organization data access
- auth/session/OTP abuse and account takeover
- driver verification bypass
- offer manipulation, race conditions and fake availability
- fare tampering, duplicate bookings and payment/webhook replay
- insecure uploads, signed URLs and document exposure
- unauthorized driver location access and stale tracking
- admin/support privilege abuse
- secrets, logging of PII and unsafe error messages
- rate limiting, dependency/container risks and denial-of-service exposure
- unsafe AI prompt/output handling and AI cost abuse

For every finding include severity, affected file/route, realistic impact, reproducible test in local/staging, remediation, regression test and remaining risk. Add automated regression tests for approved fixes. Never put credentials or personal data in the report.
