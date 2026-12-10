import { configureStore } from '@reduxjs/toolkit';
import authReducer, { logout as authLogout } from './slices/authSlice.ts';
import bookingReducer from './slices/bookingSlice.ts';
import driverReducer from './slices/driverSlice.ts';
import { setSessionExpiredHandler } from '../services/api.ts';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    booking: bookingReducer,
    driver: driverReducer,
  },
   // Middleware is configured by default, which is good for most cases.
});

// When a refresh fails the session is over: send the user back to sign-in.
setSessionExpiredHandler(() => store.dispatch(authLogout()));

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
