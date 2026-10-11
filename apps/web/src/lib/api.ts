/**
 * Loadify Web API Client Wrapper
 * Configured with local storage session persistence and NestJS API endpoints.
 */

import { LoadifyApiClient } from '@loadify/api-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

// Create singleton API instance
export const apiClient = new LoadifyApiClient(API_BASE_URL);

// Helper to initialize token from browser storage on client side
export function initAuthToken(): string | null {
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
