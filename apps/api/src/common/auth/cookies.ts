import { ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';

export const ACCESS_COOKIE = 'loadify_access_token';
export const REFRESH_COOKIE = 'loadify_refresh_token';
export const CSRF_COOKIE = 'loadify_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export const ACCESS_COOKIE_PATH = '/api';
// Scoped to the auth routes that consume it (refresh and logout), not the whole API.
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
export const CSRF_COOKIE_PATH = '/';
export const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
export const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Must outlive the access cookie: refresh is CSRF-checked and happens after the access token expires.
export const CSRF_MAX_AGE_MS = REFRESH_MAX_AGE_MS;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function cookieAuthEnabled(): boolean {
  return process.env.COOKIE_AUTH_ENABLED === 'true';
}

export function readCookie(req: any, name: string): string | null {
  const header: string | undefined = req?.headers?.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }
  return null;
}

export function isUnsafeMethod(method?: string): boolean {
  return !SAFE_METHODS.has((method || 'GET').toUpperCase());
}

/** Double-submit check: the CSRF header must equal the (JS-readable) CSRF cookie. */
export function assertCsrf(req: any): void {
  const cookie = readCookie(req, CSRF_COOKIE);
  const header = req?.headers?.[CSRF_HEADER];
  if (!cookie || typeof header !== 'string' || header.length !== cookie.length) {
    throw new ForbiddenException('CSRF token missing or invalid');
  }
  if (!crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header))) {
    throw new ForbiddenException('CSRF token missing or invalid');
  }
}
