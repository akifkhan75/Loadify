import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { RideRequest } from '../../types/types.ts';
import {
  getDriverDashboard,
  respondToRideRequest,
  driverAcceptOffer,
  driverCounterOffer,
  getLedgerBalance,
  collectCash,
  submitProofOfDelivery,
} from '../../services/api.ts';

interface DriverState {
  isOnline: boolean;
  requests: RideRequest[];
  ledgerBalance: number;
  activeBooking: any | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: DriverState = {
  isOnline: true,
  requests: [],
  ledgerBalance: 0,
  activeBooking: null,
  status: 'idle',
  error: null,
};

export const fetchDashboard = createAsyncThunk(
  'driver/fetchDashboard',
  async (driverId: string, { rejectWithValue }) => {
    try {
      const data = await getDriverDashboard(driverId);
      return data;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Failed to fetch dashboard.';
      return rejectWithValue(message);
    }
  },
);

export const fetchDriverLedger = createAsyncThunk(
  'driver/fetchLedger',
  async () => {
    try {
      const data = await getLedgerBalance();
      // minor units (paise) converted to PKR, e.g. 785000 / 100 = 7850
      return data?.balance ? Math.round(data.balance / 100) : 0;
    } catch (error: any) {
      return 0;
    }
  },
);

export const respondToRequest = createAsyncThunk(
  'driver/respondToRequest',
  async (
    params: {
      requestId: number;
      offerId?: string;
      response: 'accepted' | 'rejected' | 'offer_sent';
      newFare?: number;
      newTime?: string;
    },
    { rejectWithValue },
  ) => {
    try {
      if (params.offerId && params.response === 'accepted') {
        await driverAcceptOffer(params.offerId).catch(() => {});
      } else if (params.offerId && params.response === 'offer_sent' && params.newFare) {
        // Amount in minor units
        await driverCounterOffer(params.offerId, params.newFare * 100, params.newTime).catch(
          () => {},
        );
      } else {
        await respondToRideRequest(params.requestId, params.response, params.newTime);
      }
      return { requestId: params.requestId, response: params.response };
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Failed to respond to request.';
      return rejectWithValue(message);
    }
  },
);

export const confirmCashCollectedThunk = createAsyncThunk(
  'driver/confirmCash',
  async (shipmentId: string, { rejectWithValue }) => {
    try {
      const res = await collectCash(shipmentId);
      return res;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Failed to record cash collection.';
      return rejectWithValue(message);
    }
  },
);

export const completeDeliveryWithOtpThunk = createAsyncThunk(
  'driver/completeDelivery',
  async ({ shipmentId, otpCode }: { shipmentId: string; otpCode: string }, { rejectWithValue }) => {
    try {
      const res = await submitProofOfDelivery(shipmentId, { otpCode });
      return res;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Invalid delivery OTP code.';
      return rejectWithValue(message);
    }
  },
);

const driverSlice = createSlice({
  name: 'driver',
  initialState,
  reducers: {
    toggleOnlineStatus: (state) => {
      state.isOnline = !state.isOnline;
    },
    setActiveBooking: (state, action: PayloadAction<any>) => {
      state.activeBooking = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch dashboard
      .addCase(fetchDashboard.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchDashboard.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.requests = action.payload.requests;
        state.isOnline = action.payload.isOnline;
      })
      .addCase(fetchDashboard.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload as string;
      })
      // Ledger balance
      .addCase(fetchDriverLedger.fulfilled, (state, action) => {
        state.ledgerBalance = action.payload;
      })
      // Respond to request
      .addCase(respondToRequest.fulfilled, (state, action) => {
        state.requests = state.requests.filter((req) => req.id !== action.payload.requestId);
      })
      .addCase(respondToRequest.rejected, (state, action) => {
        state.error = action.payload as string;
      });
  },
});

export const { toggleOnlineStatus, setActiveBooking } = driverSlice.actions;

export default driverSlice.reducer;