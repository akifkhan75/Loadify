import { createSign } from 'node:crypto';

export interface PushMessage {
  title: string;
  body: string;
  /** String-only, allow-listed fields. Never secrets. */
  data: Record<string, string>;
}

export interface PushResult {
  /** Tokens the provider says are permanently invalid; the caller deletes them. */
  invalidTokens: string[];
}

export interface PushProvider {
  readonly name: string;
  send(tokens: string[], message: PushMessage): Promise<PushResult>;
}

/** Default when no provider is configured: delivers nothing, logs counts only (never tokens). */
export class LogPushProvider implements PushProvider {
  readonly name = 'log';
  constructor(private readonly log: (m: string) => void = () => undefined) {}
  async send(tokens: string[], message: PushMessage): Promise<PushResult> {
    this.log(`push (not delivered, no provider configured): "${message.title}" to ${tokens.length} device(s)`);
    return { invalidTokens: [] };
  }
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const b64url = (v: Buffer | string) => Buffer.from(v).toString('base64url');

/**
 * Firebase Cloud Messaging HTTP v1. Authenticates with a service account (RS256 JWT exchanged for a short-lived
 * OAuth token, cached until shortly before expiry). Configured via FCM_SERVICE_ACCOUNT_JSON.
 * NOTE: unit-tested against a fake fetch only; it has not been exercised against Google's live service.
 */
export class FcmPushProvider implements PushProvider {
  readonly name = 'fcm';
  private cached: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly account: { project_id: string; client_email: string; private_key: string },
    private readonly fetchFn: FetchLike = fetch as unknown as FetchLike,
    private readonly now: () => number = Date.now,
  ) {}

  private async accessToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt - 60_000 > this.now()) return this.cached.token;
    const iat = Math.floor(this.now() / 1000);
    const claims = {
      iss: this.account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    };
    const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(this.account.private_key).toString('base64url');
    const res = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${unsigned}.${signature}`,
    });
    if (!res.ok) throw new Error(`FCM auth failed (${res.status})`);
    const json = await res.json();
    this.cached = { token: json.access_token, expiresAt: this.now() + (json.expires_in ?? 3600) * 1000 };
    return this.cached.token;
  }

  async send(tokens: string[], message: PushMessage): Promise<PushResult> {
    const invalidTokens: string[] = [];
    if (tokens.length === 0) return { invalidTokens };
    const access = await this.accessToken();
    for (const token of tokens) {
      const res = await this.fetchFn(`https://fcm.googleapis.com/v1/projects/${this.account.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token, notification: { title: message.title, body: message.body }, data: message.data } }),
      });
      if (res.ok) continue;
      if (res.status === 404 || res.status === 400) {
        const body = await res.json().catch(() => ({}));
        const status = body?.error?.status;
        if (res.status === 404 || status === 'NOT_FOUND' || status === 'UNREGISTERED' || status === 'INVALID_ARGUMENT') invalidTokens.push(token);
        continue;
      }
      throw new Error(`FCM send failed (${res.status})`); // transient: let the queue retry
    }
    return { invalidTokens };
  }
}

/** FCM when FCM_SERVICE_ACCOUNT_JSON is set (and valid), otherwise the log provider. */
export function createPushProvider(env: Record<string, string | undefined> = process.env, log?: (m: string) => void): PushProvider {
  const raw = env.FCM_SERVICE_ACCOUNT_JSON;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.project_id && parsed.client_email && parsed.private_key) return new FcmPushProvider(parsed);
    } catch {
      /* fall through to the log provider */
    }
    log?.('FCM_SERVICE_ACCOUNT_JSON is set but invalid; push notifications are disabled');
  }
  return new LogPushProvider(log);
}

/** Only these keys ever reach a device; values are coerced to strings and truncated. Handover codes cannot leak here. */
const PUSH_DATA_KEYS = ['bookingId', 'shipmentId', 'templateId'] as const;
export function safePushData(data: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of PUSH_DATA_KEYS) {
    const v = data?.[k];
    if (typeof v === 'string' && v) out[k] = v.slice(0, 100);
  }
  return out;
}
