const DEFAULT_API_URL = 'http://localhost:3000/api';

/** Builds the portal's Content-Security-Policy; connections are limited to this app and the configured API. */
export function buildCsp({ apiUrl, dev }: { apiUrl?: string; dev: boolean }): string {
  const apiOrigin = new URL(apiUrl || DEFAULT_API_URL).origin;
  return [
    "default-src 'self'",
    // Next.js injects inline bootstrap scripts; 'unsafe-eval' is only needed by the dev server (HMR/refresh).
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
