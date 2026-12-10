export interface LocationDraft {
  name: string;
  lat: string;
  lng: string;
  address: string;
}

export const emptyLocationDraft = (): LocationDraft => ({ name: '', lat: '', lng: '', address: '' });

/** Validates the add-place form; returns the API payload or the first problem in plain words. */
export function validateLocationDraft(d: LocationDraft): { ok: true; payload: { name: string; lat: number; lng: number; address?: string } } | { ok: false; error: string } {
  const name = d.name.trim();
  if (!name) return { ok: false, error: 'Give the place a name' };
  if (name.length > 100) return { ok: false, error: 'Name is too long (100 characters max)' };
  const lat = d.lat.trim() === '' ? NaN : Number(d.lat);
  const lng = d.lng.trim() === '' ? NaN : Number(d.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return { ok: false, error: 'Latitude must be a number between -90 and 90' };
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return { ok: false, error: 'Longitude must be a number between -180 and 180' };
  const address = d.address.trim();
  if (address.length > 300) return { ok: false, error: 'Address is too long (300 characters max)' };
  return { ok: true, payload: { name, lat, lng, ...(address ? { address } : {}) } };
}
