# Loadify Security Review Prompt

Review the current code and tests defensively. Do not test production systems or access unauthorized data. First report findings; implement fixes only when asked/approved.

Prioritize cross-tenant access, IDOR/BOLA, auth/OTP abuse, session theft, driver verification bypass, fare tampering, concurrent offer acceptance, duplicate bookings, webhook replay, payment/refund duplication, unauthorized GPS access, insecure upload/signed URL, admin privilege misuse, secrets/PII in logs, rate limits, dependency vulnerabilities and unsafe AI output.

For every finding report severity, route/file, impact, local reproduction, fix, regression test and residual risk. Add tests for every approved fix. Never include secrets or real personal data.
