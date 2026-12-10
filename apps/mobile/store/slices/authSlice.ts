import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppView, Account, User, Driver } from '../../types/types.ts';
import {
  login,
  signup,
  persistApiSession,
  clearApiSession,
  initializeApiSession,
  USER_STORAGE_KEY,
  updateAccount as apiUpdateAccount,
} from '../../services/api.ts';
import { RootState } from '../store.ts';

function mapUserToAccount(rawUser: any): Account {
  const isDriver = rawUser.role === 'DRIVER' || rawUser.type === 'driver';
  const fullName =
    rawUser.name ||
    `${rawUser.firstName || ''} ${rawUser.lastName || ''}`.trim() ||
    rawUser.mobile;

  return {
    id: rawUser.id,
    mobile: rawUser.mobile,
    name: fullName,
    type: isDriver ? 'driver' : 'user',
  };
}

export const restoreSession = createAsyncThunk(
  'auth/restoreSession',
  async (_, { rejectWithValue }) => {
    try {
      const token = await initializeApiSession();
      if (!token) return null;
      const cached = await AsyncStorage.getItem(USER_STORAGE_KEY);
      if (!cached) return null;
      const rawUser = JSON.parse(cached);
      return mapUserToAccount(rawUser);
    } catch (e: any) {
      return rejectWithValue('Failed to restore session');
    }
  },
);

export const loginUser = createAsyncThunk(
  'auth/login',
  async ({ mobile, password }: { mobile: string; password: string }, { rejectWithValue }) => {
    try {
      const res = await login(mobile, password);
      const account = mapUserToAccount(res.user);
      await persistApiSession(res.access_token, res.user, res.refresh_token);
      return account;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Invalid mobile number or password.';
      return rejectWithValue(message);
    }
  },
);

export const signupUser = createAsyncThunk(
  'auth/signup',
  async (details: any, { rejectWithValue }) => {
    try {
      const res = await signup(details);
      const account = mapUserToAccount(res.user);
      await persistApiSession(res.access_token, res.user, res.refresh_token);
      return account;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'Registration failed.';
      return rejectWithValue(message);
    }
  },
);

export const updateAccountDetails = createAsyncThunk(
  'auth/updateAccount',
  async (
    {
      accountId,
      updates,
    }: {
      accountId: string;
      updates: Partial<User | Driver> & { currentPassword?: string };
    },
    { rejectWithValue },
  ) => {
    try {
      const account = await apiUpdateAccount(accountId, updates);
      return account;
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || 'An unknown error occurred';
      return rejectWithValue(message);
    }
  },
);

interface AuthState {
  account: Account | null;
  view: AppView;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: AuthState = {
  account: null,
  view: AppView.AUTH,
  status: 'idle',
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout: (state) => {
      state.account = null;
      state.view = AppView.AUTH;
      state.status = 'idle';
      state.error = null;
      clearApiSession().catch(() => {});
    },
    setView: (state, action: PayloadAction<AppView>) => {
      state.view = action.payload;
    },
    clearAuthError: (state) => {
      state.error = null;
      state.status = 'idle';
    },
  },
  extraReducers: (builder) => {
    builder
      // Restore Session
      .addCase(restoreSession.fulfilled, (state, action) => {
        if (action.payload) {
          state.account = action.payload;
          state.view =
            action.payload.type === 'user' ? AppView.USER_HOME : AppView.DRIVER_HOME;
          state.status = 'succeeded';
        }
      })
      // Login
      .addCase(loginUser.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.account = action.payload;
        state.view =
          action.payload.type === 'user' ? AppView.USER_HOME : AppView.DRIVER_HOME;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload as string;
      })
      // Signup
      .addCase(signupUser.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.account = action.payload;
        state.view =
          action.payload.type === 'user' ? AppView.USER_HOME : AppView.DRIVER_HOME;
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload as string;
      })
      // Update Account
      .addCase(updateAccountDetails.fulfilled, (state, action) => {
        if (action.payload) {
          state.account = action.payload as any;
        }
      });
  },
});

export const { logout, setView, clearAuthError } = authSlice.actions;

export const selectAuth = (state: RootState) => state.auth;

export default authSlice.reducer;
