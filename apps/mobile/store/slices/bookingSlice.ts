import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type { ApiCustomerShipment, ApiHandoverCodes, ApiShipmentOffer, ApiTrackingLocation, ApiVehicleCategory } from '@loadify/types';
import {
  createShipment,
  requestQuote,
  confirmShipment,
  getMyShipments,
  getVehicleCategories,
  parseBookingPrompt,
  getMyShipment,
  getShipmentOffers,
  userAcceptOffer,
  getHandoverCodes,
  getLatestLocation,
  createReview,
} from '../../services/api.ts';
import {
  BookingDraft,
  Pin,
  draftToInput,
  emptyDraft,
  LIVE_STATUSES,
  pickActiveShipment,
  pinsFromParsed,
  validateDraft,
} from '../../services/journey.ts';

export interface BookingState {
  draft: BookingDraft;
  /** Created on the server but not yet quoted/confirmed (so a retry resumes instead of duplicating). */
  pendingShipmentId: string | null;
  shipment: ApiCustomerShipment | null;
  offers: ApiShipmentOffer[];
  handoverCodes: ApiHandoverCodes | null;
  driverLocation: ApiTrackingLocation | null;
  submitting: boolean;
  accepting: string | null;
  restoring: boolean;
  reviewSubmitted: boolean;
  categories: ApiVehicleCategory[];
  /** True while the AI parser is working on the customer's sentence. */
  parsing: boolean;
  error: string | null;
}

const initialState: BookingState = {
  draft: emptyDraft(),
  pendingShipmentId: null,
  shipment: null,
  offers: [],
  handoverCodes: null,
  driverLocation: null,
  submitting: false,
  accepting: null,
  restoring: false,
  reviewSubmitted: false,
  categories: [],
  parsing: false,
  error: null,
};

export const messageOf = (error: any, fallback: string): string => {
  const m = error?.response?.data?.message;
  if (typeof m === 'string' && m) return m;
  if (Array.isArray(m) && typeof m[0] === 'string') return m[0];
  return error?.message || fallback;
};

type SubmitFailure = { message: string; shipmentId: string | null };

/**
 * create -> quote -> confirm. If it fails part-way the shipment id is kept, so the next attempt continues
 * from the quote step instead of creating a second shipment (quote and confirm are safe to repeat).
 */
export const submitBooking = createAsyncThunk<
  ApiCustomerShipment,
  void,
  { state: { booking: BookingState }; rejectValue: SubmitFailure }
>('booking/submit', async (_, { getState, rejectWithValue }) => {
  const { draft, pendingShipmentId } = getState().booking;
  const validation = validateDraft(draft);
  if (!validation.ok && !pendingShipmentId) {
    return rejectWithValue({ message: Object.values(validation.errors)[0] as string, shipmentId: null });
  }

  let id = pendingShipmentId;
  try {
    if (!id) {
      const created = await createShipment(draftToInput(draft));
      id = created.id;
    }
    await requestQuote(id);
    await confirmShipment(id);
    return await getMyShipment(id);
  } catch (error: any) {
    return rejectWithValue({ message: messageOf(error, 'Could not create your booking'), shipmentId: id });
  }
});

export interface JourneySnapshot {
  shipment: ApiCustomerShipment;
  offers: ApiShipmentOffer[];
  handoverCodes: ApiHandoverCodes | null;
  driverLocation: ApiTrackingLocation | null;
}

/** One poll: the shipment, plus whatever the current stage needs. Side data failing never hides the shipment. */
export const refreshJourney = createAsyncThunk<JourneySnapshot, string, { rejectValue: string }>(
  'booking/refresh',
  async (shipmentId, { rejectWithValue }) => {
    try {
      const shipment = await getMyShipment(shipmentId);
      const awaitingOffers = shipment.status === 'PENDING' && !!shipment.quote;
      const live = (LIVE_STATUSES as readonly string[]).includes(shipment.status);
      const [offers, handoverCodes, driverLocation] = await Promise.all([
        awaitingOffers ? getShipmentOffers(shipmentId) : Promise.resolve([] as ApiShipmentOffer[]),
        live ? getHandoverCodes(shipmentId).catch(() => null) : Promise.resolve(null),
        live ? getLatestLocation(shipmentId).catch(() => null) : Promise.resolve(null),
      ]);
      return { shipment, offers, handoverCodes, driverLocation };
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'Could not refresh your booking'));
    }
  },
);

export const acceptOffer = createAsyncThunk<void, string, { state: { booking: BookingState }; rejectValue: string }>(
  'booking/acceptOffer',
  async (offerId, { getState, dispatch, rejectWithValue }) => {
    try {
      await userAcceptOffer(offerId);
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'Could not accept this offer'));
    }
    const id = getState().booking.shipment?.id;
    if (id) await dispatch(refreshJourney(id));
  },
);

/** On app start: pick up the newest in-progress shipment from the server. */
export const restoreJourney = createAsyncThunk<void, void, { rejectValue: string }>(
  'booking/restore',
  async (_, { dispatch, rejectWithValue }) => {
    try {
      const active = pickActiveShipment(await getMyShipments());
      if (active) await dispatch(refreshJourney(active.id));
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'Could not load your bookings'));
    }
  },
);

/** Vehicle types the customer can pick from. Failing to load them just hides the choice ("any vehicle"). */
export const loadCategories = createAsyncThunk<ApiVehicleCategory[]>('booking/categories', async () => {
  try {
    return await getVehicleCategories();
  } catch {
    return [];
  }
});

/** Turns a typed or dictated sentence into pins. It only pre-fills the form; the customer still confirms. */
export const fillFromPrompt = createAsyncThunk<{ pickup: Pin; dropoff: Pin }, string, { rejectValue: string }>(
  'booking/fillFromPrompt',
  async (prompt, { rejectWithValue }) => {
    try {
      const pins = pinsFromParsed(await parseBookingPrompt(prompt.trim()));
      if (!pins) return rejectWithValue('ai_parse_failed');
      return pins;
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'ai_parse_failed'));
    }
  },
);

export const submitReview = createAsyncThunk<
  void,
  { rating: number; comment?: string },
  { state: { booking: BookingState }; rejectValue: string }
>('booking/review', async ({ rating, comment }, { getState, rejectWithValue }) => {
  const shipment = getState().booking.shipment;
  const revieweeId = shipment?.driver?.accountId;
  if (!shipment || !revieweeId) return rejectWithValue('There is no driver to review for this shipment');
  try {
    await createReview({ shipmentId: shipment.id, revieweeId, rating, comment });
  } catch (error: any) {
    return rejectWithValue(messageOf(error, 'Could not submit your review'));
  }
});

const bookingSlice = createSlice({
  name: 'booking',
  initialState,
  reducers: {
    setPickupAddress: (s, a: PayloadAction<string>) => { s.draft.pickupAddress = a.payload; s.pendingShipmentId = null; },
    setDropoffAddress: (s, a: PayloadAction<string>) => { s.draft.dropoffAddress = a.payload; s.pendingShipmentId = null; },
    setPin: (s, a: PayloadAction<{ which: 'pickup' | 'dropoff'; pin: Pin }>) => {
      if (a.payload.which === 'pickup') s.draft.pickupPin = a.payload.pin;
      else s.draft.dropoffPin = a.payload.pin;
      s.pendingShipmentId = null;
    },
    setVehicleCategory: (s, a: PayloadAction<string | null>) => { s.draft.vehicleCategoryId = a.payload; s.pendingShipmentId = null; },
    setWeightKg: (s, a: PayloadAction<string>) => { s.draft.weightKg = a.payload; s.pendingShipmentId = null; },
    setDescription: (s, a: PayloadAction<string>) => { s.draft.description = a.payload; s.pendingShipmentId = null; },
    clearError: (s) => { s.error = null; },
    resetBooking: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(submitBooking.pending, (s) => { s.submitting = true; s.error = null; })
      .addCase(submitBooking.fulfilled, (s, a) => {
        s.submitting = false;
        s.shipment = a.payload;
        s.offers = [];
        s.pendingShipmentId = null;
        s.draft = emptyDraft();
      })
      .addCase(submitBooking.rejected, (s, a) => {
        s.submitting = false;
        s.error = a.payload?.message ?? a.error.message ?? 'Could not create your booking';
        if (a.payload?.shipmentId) s.pendingShipmentId = a.payload.shipmentId;
      })
      .addCase(refreshJourney.fulfilled, (s, a) => {
        s.shipment = a.payload.shipment;
        s.offers = a.payload.offers;
        s.handoverCodes = a.payload.handoverCodes;
        s.driverLocation = a.payload.driverLocation;
      })
      .addCase(refreshJourney.rejected, (s, a) => { s.error = a.payload ?? 'Could not refresh your booking'; })
      .addCase(acceptOffer.pending, (s, a) => { s.accepting = a.meta.arg; s.error = null; })
      .addCase(acceptOffer.fulfilled, (s) => { s.accepting = null; })
      .addCase(acceptOffer.rejected, (s, a) => { s.accepting = null; s.error = a.payload ?? 'Could not accept this offer'; })
      .addCase(restoreJourney.pending, (s) => { s.restoring = true; })
      .addCase(restoreJourney.fulfilled, (s) => { s.restoring = false; })
      .addCase(restoreJourney.rejected, (s, a) => { s.restoring = false; s.error = a.payload ?? null; })
      .addCase(loadCategories.fulfilled, (s, a) => { s.categories = a.payload; })
      .addCase(fillFromPrompt.pending, (s) => { s.parsing = true; s.error = null; })
      .addCase(fillFromPrompt.fulfilled, (s, a) => {
        s.parsing = false;
        s.draft.pickupPin = a.payload.pickup;
        s.draft.dropoffPin = a.payload.dropoff;
        s.pendingShipmentId = null;
      })
      .addCase(fillFromPrompt.rejected, (s, a) => { s.parsing = false; s.error = a.payload ?? 'ai_parse_failed'; })
      .addCase(submitReview.fulfilled, (s) => { s.reviewSubmitted = true; })
      .addCase(submitReview.rejected, (s, a) => { s.error = a.payload ?? 'Could not submit your review'; });
  },
});

export const {
  setPickupAddress,
  setDropoffAddress,
  setPin,
  setWeightKg,
  setDescription,
  setVehicleCategory,
  clearError,
  resetBooking,
} = bookingSlice.actions;

export default bookingSlice.reducer;
