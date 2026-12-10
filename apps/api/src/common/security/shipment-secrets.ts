import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomInt } from 'node:crypto';

/** Fields that must never leave the API except through the owner-only handover-codes endpoint. */
const SECRET_FIELDS = ['otpPickup', 'otpDelivery', 'otpFailedAttempts'] as const;
export type ShipmentSecretField = (typeof SECRET_FIELDS)[number];

/** Returns a copy of a shipment row without its handover codes. Safe on null/undefined. */
export function stripShipmentSecrets<T extends object>(shipment: T): Omit<T, ShipmentSecretField>;
export function stripShipmentSecrets<T extends object>(shipment: T | null | undefined): Omit<T, ShipmentSecretField> | null;
export function stripShipmentSecrets<T extends object>(shipment: T | null | undefined) {
  if (!shipment) return null;
  const copy = { ...shipment } as Record<string, unknown>;
  for (const f of SECRET_FIELDS) delete copy[f];
  return copy;
}

/** 6-digit zero-padded code from a CSPRNG. */
export function generateHandoverCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

const VERSION_PREFIX = 'v1:';
const KEY_ENV = 'HANDOVER_CODE_KEY';

export type HandoverField = 'otpPickup' | 'otpDelivery';

/**
 * 32-byte AES key. Production must configure HANDOVER_CODE_KEY (base64 or hex of >= 32 random bytes) so that a
 * database leak alone does not reveal active codes. Outside production we derive a key from JWT_SECRET so local
 * development and tests work without extra setup.
 */
function handoverKey(): Buffer {
  const configured = process.env[KEY_ENV];
  if (configured) {
    const raw = /^[0-9a-fA-F]{64,}$/.test(configured) ? Buffer.from(configured, 'hex') : Buffer.from(configured, 'base64');
    if (raw.length < 32) throw new Error(`${KEY_ENV} must decode to at least 32 bytes`);
    return Buffer.from(hkdfSync('sha256', raw, Buffer.alloc(0), 'loadify/handover-code/v1', 32));
  }
  if (process.env.NODE_ENV === 'production') throw new Error(`${KEY_ENV} is required in production`);
  const fallback = process.env.JWT_SECRET;
  if (!fallback) throw new Error(`${KEY_ENV} (or JWT_SECRET outside production) must be set`);
  return Buffer.from(hkdfSync('sha256', Buffer.from(fallback), Buffer.alloc(0), 'loadify/handover-code/dev', 32));
}

/** Binds a ciphertext to its shipment and field, so a value copied to another row or field will not decrypt. */
const aad = (shipmentId: string, field: HandoverField) => Buffer.from(`${shipmentId}:${field}`);

/** AES-256-GCM: `v1:` + base64url(iv | tag | ciphertext). */
export function encryptHandoverCode(plain: string, shipmentId: string, field: HandoverField): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', handoverKey(), iv);
  cipher.setAAD(aad(shipmentId, field));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return VERSION_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export const isEncryptedHandoverCode = (stored: string | null | undefined): boolean =>
  typeof stored === 'string' && stored.startsWith(VERSION_PREFIX);

/**
 * The plaintext code. Values without the version prefix are legacy plaintext rows (written before encryption)
 * and are returned as they are; callers upgrade them with `encryptHandoverCode`. A tampered, truncated or
 * wrongly-bound ciphertext throws instead of yielding a code.
 */
export function decryptHandoverCode(stored: string, shipmentId: string, field: HandoverField): string {
  if (!isEncryptedHandoverCode(stored)) return stored;
  const raw = Buffer.from(stored.slice(VERSION_PREFIX.length), 'base64url');
  if (raw.length < 12 + 16 + 1) throw new Error('Corrupt handover code');
  const decipher = createDecipheriv('aes-256-gcm', handoverKey(), raw.subarray(0, 12));
  decipher.setAAD(aad(shipmentId, field));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

/** Pickup and delivery codes issued when a driver is assigned to a shipment, encrypted for storage. */
export function issueHandoverCodes(shipmentId: string) {
  return {
    otpPickup: encryptHandoverCode(generateHandoverCode(), shipmentId, 'otpPickup'),
    otpDelivery: encryptHandoverCode(generateHandoverCode(), shipmentId, 'otpDelivery'),
    otpFailedAttempts: 0,
  };
}
