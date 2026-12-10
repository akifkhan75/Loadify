import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { ApiDriverJob, ApiDriverOpenOffer, ApiVerificationDocument } from '@loadify/types';
import {
  getDriverDashboard,
  setDriverOnline,
  getDriverOpenOffers,
  getDriverJobs,
  getLedgerBalance,
  getMyVerificationDocuments,
  driverAcceptOffer,
  driverCounterOffer,
  transitionBooking,
  submitProofOfPickup,
  submitProofOfDelivery,
  collectCash,
} from '../../services/api.ts';
import { messageOf } from './bookingSlice.ts';

export interface DriverState {
  isOnline: boolean;
  /** PENDING | APPROVED | REJECTED | EXPIRED, or null before the first load. */
  verificationStatus: string | null;
  documents: ApiVerificationDocument[];
  offers: ApiDriverOpenOffer[];
  jobs: { active: ApiDriverJob[]; recent: ApiDriverJob[] };
  /** Integer minor units, as stored in the ledger. */
  ledgerBalanceMinor: number;
  loaded: boolean;
  loading: boolean;
  /** The id of the offer/job an action is currently running for. */
  busy: string | null;
  error: string | null;
}

const initialState: DriverState = {
  isOnline: false,
  verificationStatus: null,
  documents: [],
  offers: [],
  jobs: { active: [], recent: [] },
  ledgerBalanceMinor: 0,
  loaded: false,
  loading: false,
  busy: null,
  error: null,
};

interface HomeSnapshot {
  isOnline: boolean;
  verificationStatus: string | null;
  documents: ApiVerificationDocument[];
  offers: ApiDriverOpenOffer[];
  jobs: { active: ApiDriverJob[]; recent: ApiDriverJob[] };
  ledgerBalanceMinor: number;
}

/** Everything the driver sees, straight from the server. Approval gates the rest, so unapproved drivers skip it. */
export const loadDriverHome = createAsyncThunk<HomeSnapshot, void, { rejectValue: string }>(
  'driver/loadHome',
  async (_, { rejectWithValue }) => {
    try {
      const dashboard = await getDriverDashboard();
      if (dashboard.verificationStatus !== 'APPROVED') {
        const documents = await getMyVerificationDocuments().catch(() => [] as ApiVerificationDocument[]);
        return {
          isOnline: false,
          verificationStatus: dashboard.verificationStatus,
          documents,
          offers: [],
          jobs: { active: [], recent: [] },
          ledgerBalanceMinor: 0,
        };
      }
      const [offers, jobs, ledger] = await Promise.all([
        getDriverOpenOffers(),
        getDriverJobs(),
        getLedgerBalance().catch(() => ({ balance: 0 })),
      ]);
      return {
        isOnline: dashboard.isOnline,
        verificationStatus: dashboard.verificationStatus,
        documents: [],
        offers,
        jobs,
        ledgerBalanceMinor: ledger.balance ?? 0,
      };
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'Could not load your dashboard'));
    }
  },
);

/** Runs a server action, then reloads, so the screen only ever shows what the server confirmed. */
function action<A>(type: string, run: (arg: A) => Promise<unknown>, fallback: string) {
  return createAsyncThunk<void, A, { rejectValue: string }>(type, async (arg, { dispatch, rejectWithValue }) => {
    try {
      await run(arg);
    } catch (error: any) {
      // Reload anyway: a half-finished action (e.g. proof saved, status change lost) must be visible.
      await dispatch(loadDriverHome());
      return rejectWithValue(messageOf(error, fallback));
    }
    await dispatch(loadDriverHome());
  });
}

export const changeOnlineStatus = createAsyncThunk<boolean, boolean, { rejectValue: string }>(
  'driver/setOnline',
  async (isOnline, { rejectWithValue }) => {
    try {
      return (await setDriverOnline(isOnline)).isOnline;
    } catch (error: any) {
      return rejectWithValue(messageOf(error, 'Could not change your status'));
    }
  },
);

export const acceptOpenOffer = action<string>('driver/acceptOffer', (offerId) => driverAcceptOffer(offerId), 'Could not accept this offer');

export const counterOpenOffer = action<{ offerId: string; amountMinor: number; note?: string }>(
  'driver/counterOffer',
  ({ offerId, amountMinor, note }) => driverCounterOffer(offerId, amountMinor, note),
  'Could not send your counter-offer',
);

export const advanceJob = action<{ shipmentId: string; to: string }>(
  'driver/advanceJob',
  ({ shipmentId, to }) => transitionBooking(shipmentId, to),
  'Could not update this job',
);

/** Submit the customer's pickup code, then leave for the destination (the status change follows the proof). */
export const completePickup = action<{ shipmentId: string; code: string }>(
  'driver/completePickup',
  async ({ shipmentId, code }) => {
    await submitProofOfPickup(shipmentId, { otpCode: code });
    await transitionBooking(shipmentId, 'IN_TRANSIT');
  },
  'Could not verify the pickup code',
);

/** Submit the receiver's delivery code, then mark the job delivered. */
export const completeDelivery = action<{ shipmentId: string; code: string }>(
  'driver/completeDelivery',
  async ({ shipmentId, code }) => {
    await submitProofOfDelivery(shipmentId, { otpCode: code });
    await transitionBooking(shipmentId, 'DELIVERED');
  },
  'Could not verify the delivery code',
);

export const recordCashCollected = action<string>('driver/collectCash', (shipmentId) => collectCash(shipmentId), 'Could not record the cash collection');

const pending = (s: DriverState, a: { meta: { arg: any } }, key: (arg: any) => string) => {
  s.busy = key(a.meta.arg);
  s.error = null;
};

const driverSlice = createSlice({
  name: 'driver',
  initialState,
  reducers: {
    clearDriverError: (s) => { s.error = null; },
    resetDriver: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadDriverHome.pending, (s) => { s.loading = true; })
      .addCase(loadDriverHome.fulfilled, (s, a) => {
        s.loading = false;
        s.loaded = true;
        Object.assign(s, a.payload);
      })
      .addCase(loadDriverHome.rejected, (s, a) => { s.loading = false; s.error = a.payload ?? 'Could not load your dashboard'; })
      .addCase(changeOnlineStatus.pending, (s) => { s.busy = 'status'; s.error = null; })
      .addCase(changeOnlineStatus.fulfilled, (s, a) => { s.busy = null; s.isOnline = a.payload; })
      .addCase(changeOnlineStatus.rejected, (s, a) => { s.busy = null; s.error = a.payload ?? 'Could not change your status'; });

    const keyed: [{ pending: any; fulfilled: any; rejected: any }, (arg: any) => string][] = [
      [acceptOpenOffer, (id: string) => id],
      [counterOpenOffer, (a: { offerId: string }) => a.offerId],
      [advanceJob, (a: { shipmentId: string }) => a.shipmentId],
      [completePickup, (a: { shipmentId: string }) => a.shipmentId],
      [completeDelivery, (a: { shipmentId: string }) => a.shipmentId],
      [recordCashCollected, (id: string) => id],
    ];
    for (const [thunk, key] of keyed) {
      builder
        .addCase(thunk.pending, (s: DriverState, a: any) => pending(s, a, key))
        .addCase(thunk.fulfilled, (s: DriverState) => { s.busy = null; })
        .addCase(thunk.rejected, (s: DriverState, a: any) => { s.busy = null; s.error = a.payload ?? a.error?.message ?? 'Something went wrong'; });
    }
  },
});

export const { clearDriverError, resetDriver } = driverSlice.actions;
export default driverSlice.reducer;
