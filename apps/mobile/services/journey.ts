import type { ApiCustomerShipment, ApiShipmentOffer, CreateShipmentInput } from '@loadify/types';

export type JourneyPhase =
  | 'INPUT'
  | 'NEEDS_QUOTE'
  | 'AWAITING_OFFERS'
  | 'OFFERS'
  | 'ASSIGNED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'ENDED';

export const LIVE_STATUSES = ['ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT'] as const;
const OPEN_OFFER_STATUSES = ['PENDING', 'COUNTERED'];

export const OFFERS_POLL_MS = 4000;
export const ACTIVE_POLL_MS = 8000;
export const LOCATION_POLL_MS = 10000;
const MAX_WEIGHT_KG = 50000;
const RESUME_PENDING_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Offers the customer can still accept: open and not past their expiry. */
export function liveOffers(offers: ApiShipmentOffer[], now = Date.now()): ApiShipmentOffer[] {
  return offers.filter(
    (o) => OPEN_OFFER_STATUSES.includes(o.status) && !!o.terms && new Date(o.terms.expiresAt).getTime() > now,
  );
}

/** Where the customer is in the journey, derived only from server state (so it survives app restarts). */
export function journeyPhase(
  shipment: ApiCustomerShipment | null,
  offers: ApiShipmentOffer[],
  now = Date.now(),
): JourneyPhase {
  if (!shipment) return 'INPUT';
  switch (shipment.status) {
    case 'PENDING':
      if (!shipment.quote) return 'NEEDS_QUOTE';
      return liveOffers(offers, now).length > 0 ? 'OFFERS' : 'AWAITING_OFFERS';
    case 'ACCEPTED':
    case 'DISPATCHED':
    case 'ARRIVED':
    case 'LOADING':
      return 'ASSIGNED';
    case 'IN_TRANSIT':
      return 'IN_TRANSIT';
    case 'DELIVERED':
      return 'DELIVERED';
    default:
      return 'ENDED';
  }
}

/** On app start: the newest shipment still in progress (live, or recently created and awaiting a driver). */
export function pickActiveShipment(shipments: ApiCustomerShipment[], now = Date.now()): ApiCustomerShipment | null {
  const candidates = shipments.filter((s) => {
    if ((LIVE_STATUSES as readonly string[]).includes(s.status)) return true;
    return s.status === 'PENDING' && now - new Date(s.createdAt).getTime() < RESUME_PENDING_WINDOW_MS;
  });
  candidates.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return candidates[0] ?? null;
}

export function isFinished(status: string): boolean {
  return status === 'DELIVERED' || status === 'CANCELLED' || status === 'FAILED';
}

/** i18n key for a server shipment status. */
export function statusKey(status: string): string {
  return `shipment_status_${status.toLowerCase()}`;
}

export interface Pin {
  lat: number;
  lng: number;
}

export interface BookingDraft {
  pickupAddress: string;
  dropoffAddress: string;
  pickupPin: Pin | null;
  dropoffPin: Pin | null;
  /** Kept as text because it comes from an input field. */
  weightKg: string;
  description: string;
  /** null = any vehicle that can carry the cargo. */
  vehicleCategoryId: string | null;
}

export const emptyDraft = (): BookingDraft => ({
  pickupAddress: '',
  dropoffAddress: '',
  pickupPin: null,
  dropoffPin: null,
  weightKg: '',
  description: '',
  vehicleCategoryId: null,
});

export type DraftErrors = Partial<Record<'pickup' | 'dropoff' | 'weight', string>>;

export function validateDraft(draft: BookingDraft): { ok: boolean; errors: DraftErrors } {
  const errors: DraftErrors = {};
  if (!draft.pickupPin) errors.pickup = 'pickup_pin_required';
  if (!draft.dropoffPin) errors.dropoff = 'dropoff_pin_required';
  const w = draft.weightKg.trim() === '' ? NaN : Number(draft.weightKg);
  if (!Number.isFinite(w) || w <= 0) errors.weight = 'weight_required';
  else if (w > MAX_WEIGHT_KG) errors.weight = 'weight_too_large';
  return { ok: Object.keys(errors).length === 0, errors };
}

/** The request body for creating the shipment. Throws if the draft is invalid (callers validate first). */
export function draftToInput(draft: BookingDraft): CreateShipmentInput {
  const { ok } = validateDraft(draft);
  if (!ok || !draft.pickupPin || !draft.dropoffPin) throw new Error('Booking draft is not valid');
  const pickupAddress = draft.pickupAddress.trim();
  const dropoffAddress = draft.dropoffAddress.trim();
  const description = draft.description.trim();
  return {
    pickupLat: draft.pickupPin.lat,
    pickupLng: draft.pickupPin.lng,
    dropoffLat: draft.dropoffPin.lat,
    dropoffLng: draft.dropoffPin.lng,
    ...(pickupAddress ? { pickupAddress } : {}),
    ...(dropoffAddress ? { dropoffAddress } : {}),
    cargo: { weight: Number(draft.weightKg), cargoType: 'GENERAL', ...(description ? { description } : {}) },
    ...(draft.vehicleCategoryId ? { vehicleCategoryId: draft.vehicleCategoryId } : {}),
  };
}

/** Handover codes are shown to the customer in the order the handovers happen. */
export function codeToShow(
  shipment: ApiCustomerShipment,
  codes: { pickupCode: string | null; deliveryCode: string | null } | null,
): { kind: 'pickup' | 'delivery'; code: string } | null {
  if (!codes) return null;
  if (codes.pickupCode) return { kind: 'pickup', code: codes.pickupCode };
  if (codes.deliveryCode) return { kind: 'delivery', code: codes.deliveryCode };
  return null;
}

/**
 * AI output is untrusted: accept it only when it is a plausible pair of coordinates, and use it just to pre-fill
 * the pins. The customer reviews and confirms; nothing here books, prices or pays.
 */
export function pinsFromParsed(parsed: unknown): { pickup: Pin; dropoff: Pin } | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const p = parsed as Record<string, unknown>;
  const pin = (lat: unknown, lng: unknown): Pin | null =>
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? { lat, lng }
      : null;
  const pickup = pin(p.pickupLat, p.pickupLng);
  const dropoff = pin(p.dropoffLat, p.dropoffLng);
  return pickup && dropoff ? { pickup, dropoff } : null;
}
