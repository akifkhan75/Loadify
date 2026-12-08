/**
 * Loadify Web API Client Wrapper
 *
 * When NEXT_PUBLIC_USE_COOKIE_AUTH=true the business portal relies on
 * httpOnly cookies set by the API's Set-Cookie header (requires the API
 * to send SameSite=Strict, Secure, HttpOnly cookies and the CSRF double-
 * submit token).  This prevents XSS from stealing the JWT.
 *
 * When cookie auth is disabled (default during development) the client
 * falls back to localStorage for backwards compatibility.
 */

import { LoadifyApiClient } from '@loadify/api-client';
import { cookieAuthEnabled, readCsrfToken } from './auth-cookies.js';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

export const apiClient = new LoadifyApiClient(API_BASE_URL);

if (typeof window !== 'undefined' && cookieAuthEnabled()) {
  apiClient.setCredentialsMode('include');
  apiClient.setRequestHeaderProvider(getCsrfHeaders);
  apiClient.enableCookieRefresh(() => {
    // Refresh cookie is gone/expired: send the user back to sign in.
    if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
  });
}

export function initAuthToken(): string | null {
  if (cookieAuthEnabled()) return null;
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('loadify_auth_token');
    if (token) {
      apiClient.setAuthToken(token);
      return token;
    }
  }
  return null;
}

export function saveAuthToken(token: string): void {
  if (cookieAuthEnabled()) return;
  if (typeof window !== 'undefined') {
    localStorage.setItem('loadify_auth_token', token);
    apiClient.setAuthToken(token);
  }
}

export function clearAuthToken(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('loadify_auth_token');
    localStorage.removeItem('loadify_active_org');
    apiClient.clearAuthToken();
  }
}

export function getCsrfHeaders(): Record<string, string> {
  if (!cookieAuthEnabled()) return {};
  const csrf = readCsrfToken();
  return csrf ? { 'x-csrf-token': csrf } : {};
}

export function getActiveOrgId(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('loadify_active_org');
  }
  return null;
}

export function setActiveOrgId(orgId: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('loadify_active_org', orgId);
  }
}

/**
 * Format minor units (paisa) to Pakistani Rupee display
 */
export function formatPKR(minorAmount: number = 0): string {
  const pkr = minorAmount / 100;
  return `Rs. ${pkr.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

/**
 * Format ISO UTC string to Pakistani local formatted string
 */
export function formatPKDate(isoString?: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('en-PK', {
      timeZone: 'Asia/Karachi',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return isoString;
  }
}
