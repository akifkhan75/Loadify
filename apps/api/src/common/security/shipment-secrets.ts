import { randomInt } from 'node:crypto';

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

/** Pickup and delivery codes issued when a driver is assigned to a shipment. */
export function issueHandoverCodes() {
  return { otpPickup: generateHandoverCode(), otpDelivery: generateHandoverCode(), otpFailedAttempts: 0 };
}
