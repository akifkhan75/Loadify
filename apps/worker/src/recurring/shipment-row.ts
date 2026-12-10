// Mirror of apps/api/src/business/shipment-row.ts: payloads are untrusted again when the worker runs them.
/** A validation problem in a row/payload; its message is safe to show to whoever supplied it. */
export class RowError extends Error {}

export const isBlank = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
export const cleanText = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

/** Validates one imported row or recurring payload and maps it to shipment fields. Never trusts the supplier. */
export function parseShipmentRow(row: any) {
  if (!row || typeof row !== 'object') throw new RowError('Row is not an object');
  if (['pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng'].some((k) => isBlank(row[k]))) {
    throw new RowError('Missing coordinate data');
  }
  const pickupLat = Number(row.pickupLat);
  const pickupLng = Number(row.pickupLng);
  const dropoffLat = Number(row.dropoffLat);
  const dropoffLng = Number(row.dropoffLng);
  const validLat = (v: number) => Number.isFinite(v) && v >= -90 && v <= 90;
  const validLng = (v: number) => Number.isFinite(v) && v >= -180 && v <= 180;
  if (!validLat(pickupLat) || !validLat(dropoffLat) || !validLng(pickupLng) || !validLng(dropoffLng)) {
    throw new RowError('Invalid coordinate data');
  }

  const weight = isBlank(row.cargoWeightKg) ? NaN : Number(row.cargoWeightKg);
  if (!isBlank(row.cargoWeightKg) && !(Number.isFinite(weight) && weight > 0 && weight <= 50000)) {
    throw new RowError('Cargo weight must be a positive number up to 50,000 kg');
  }

  return {
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    pickupAddress: cleanText(row.pickupAddress, 300),
    dropoffAddress: cleanText(row.dropoffAddress, 300),
    cargoProfile: Number.isFinite(weight)
      ? { create: { weight, cargoType: 'GENERAL' as const, description: cleanText(row.cargoDescription, 500) ?? undefined } }
      : undefined,
  };
}

/** Hours between the cron firing and the pickup itself (so a 08:00 job can book a pickup the next morning). */
export const MAX_LEAD_HOURS = 24 * 30;
export function parseLeadHours(payload: any): number {
  if (isBlank(payload?.leadHours)) return 24;
  const v = Number(payload.leadHours);
  if (!Number.isFinite(v) || v < 0 || v > MAX_LEAD_HOURS) throw new RowError(`leadHours must be between 0 and ${MAX_LEAD_HOURS}`);
  return v;
}
