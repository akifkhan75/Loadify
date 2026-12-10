export const API_PREFIX = '/api';
const DEFAULT_PORT = 3000;

export interface ApiConfig {
  /** Scheme + host (+ port), no path: used for the websocket gateway. */
  origin: string;
  /** Origin plus the API prefix: used for REST calls (the API serves everything under /api). */
  baseUrl: string;
}

/**
 * Builds the API endpoints from an optional configured URL. The configured value may or may not already
 * include the `/api` prefix; either way REST gets exactly one prefix and sockets get the bare origin
 * (socket.io would otherwise treat a path as a namespace).
 */
export function resolveApiConfig(configured: string | undefined | null, platform: string): ApiConfig {
  const fallbackHost = platform === 'android' ? '10.0.2.2' : 'localhost';
  const raw = (configured ?? '').trim() || `http://${fallbackHost}:${DEFAULT_PORT}`;
  // Not `new URL(raw).origin`: React Native's URL polyfill does not implement `origin`.
  const match = raw.match(/^(https?:\/\/[^/?#\s]+)/i);
  if (!match) throw new Error(`Invalid API URL: ${raw}`);
  const origin = match[1];
  return { origin, baseUrl: `${origin}${API_PREFIX}` };
}
