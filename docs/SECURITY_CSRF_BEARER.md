# CSRF posture (Bearer tokens)

Loadify API authentication uses Bearer access tokens in the `Authorization` header. Classic cross-site request forgery against cookie sessions does **not** apply to this design.

## Current default
- Mobile / web clients send `Authorization: Bearer <access_token>`.
- Web historically persisted tokens in `localStorage` (XSS is the primary browser risk).

## When cookie auth is enabled
Set `NEXT_PUBLIC_USE_COOKIE_AUTH=true` and issue HTTP-only `Secure; SameSite=Strict` cookies from the API. Then:
1. Require a CSRF double-submit token (see `apps/web/src/lib/auth-cookies.ts`) on mutating requests.
2. Prefer short-lived access cookies + refresh rotation.

Until cookie auth ships for the admin portal, do not add CSRF middleware solely for Bearer clients.
