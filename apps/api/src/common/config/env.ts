import { z } from 'zod';

const weakSecrets = new Set([
  'secretKey',
  'super-secret-loadify-jwt-key-pakistan-2026',
  'super-secret-loadify-refresh-key-2026',
  'whsec_loadify_test_secret_pakistan_2026',
  'change-me',
  'password',
]);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  REDIS_URL: z.string().optional(),
  WEBHOOK_SECRET: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_BUCKET: z.string().optional(),
  STORAGE_ACCESS_KEY: z.string().optional(),
  STORAGE_SECRET_KEY: z.string().optional(),
  STORAGE_PUBLIC_HOST: z.string().optional(),
  STORAGE_REGION: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  ADMIN_IP_ALLOWLIST: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  APPLE_OAUTH_CLIENT_ID: z.string().optional(),
  AI_PROVIDER: z.enum(['mock', 'openai', 'gemini']).optional().default('mock'),
  AI_API_KEY: z.string().optional(),
  PAYMENT_PROVIDER: z.enum(['mock', 'stripe']).optional().default('mock'),
  MFA_ENCRYPTION_KEY: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function validateEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (weakSecrets.has(env.JWT_SECRET)) {
      throw new Error('JWT_SECRET must not use a weak/default value in production');
    }
    const webhook = env.STRIPE_WEBHOOK_SECRET || env.WEBHOOK_SECRET;
    if (!webhook || weakSecrets.has(webhook)) {
      throw new Error('WEBHOOK_SECRET/STRIPE_WEBHOOK_SECRET required and must not be weak in production');
    }
  }

  if (env.NODE_ENV === 'production' && !/^[0-9a-fA-F]{64}$/.test(env.MFA_ENCRYPTION_KEY ?? '')) {
      throw new Error('MFA_ENCRYPTION_KEY (64 hex chars) is required in production so TOTP secrets are encrypted at rest');
  }

  cached = env;
  return env;
}

export function getEnv(): AppEnv {
  if (!cached) {
    return validateEnv();
  }
  return cached;
}
