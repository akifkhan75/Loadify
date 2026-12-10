/**
 * Optional HTTP-only cookie helpers for the business portal.
 * Enable by setting NEXT_PUBLIC_USE_COOKIE_AUTH=true and implementing
 * Set-Cookie from the API (Wave F). Until then, Bearer + localStorage remains default.
 *
 * CSRF: when cookie auth is enabled, pair with SameSite=strict cookies and a
 * double-submit CSRF token on mutating requests.
 */

export const AUTH_COOKIE_NAME = 'loadify_access_token';
export const CSRF_COOKIE_NAME = 'loadify_csrf';

export function cookieAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_COOKIE_AUTH === 'true';
}

export function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE_NAME}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}
