import authReducer, { logout, setView, clearAuthError } from '../store/slices/authSlice.ts';
import bookingReducer from '../store/slices/bookingSlice.ts';
import driverReducer from '../store/slices/driverSlice.ts';
import { AppView } from '../types/types.ts';
import { createApiClient } from '@loadify/api-client';

describe('Loadify Mobile Integration Tests', () => {
  describe('authSlice Reducer', () => {
    it('initializes with default auth state', () => {
      const state = authReducer(undefined, { type: 'unknown' });
      expect(state.account).toBeNull();
      expect(state.view).toBe(AppView.AUTH);
      expect(state.status).toBe('idle');
      expect(state.error).toBeNull();
    });

    it('handles logout by clearing session and resetting view', () => {
      const loggedInState = {
        account: {
          id: 'user-123',
          mobile: '03001234567',
          name: 'Ahmed Khan',
          type: 'user' as const,
        },
        view: AppView.USER_HOME,
        status: 'succeeded' as const,
        error: null,
      };

      const nextState = authReducer(loggedInState, logout());
      expect(nextState.account).toBeNull();
      expect(nextState.view).toBe(AppView.AUTH);
      expect(nextState.status).toBe('idle');
    });

    it('switches views correctly', () => {
      const state = authReducer(undefined, setView(AppView.DRIVER_HOME));
      expect(state.view).toBe(AppView.DRIVER_HOME);
    });

    it('clears auth error properly', () => {
      const errorState = {
        account: null,
        view: AppView.AUTH,
        status: 'failed' as const,
        error: 'Invalid credentials',
      };
      const nextState = authReducer(errorState, clearAuthError());
      expect(nextState.error).toBeNull();
      expect(nextState.status).toBe('idle');
    });
  });

  describe('slices start from honest empty state', () => {
    it('booking has no shipment, offers or pending id until the server provides them', () => {
      const state = bookingReducer(undefined, { type: 'unknown' });
      expect(state).toMatchObject({ shipment: null, offers: [], pendingShipmentId: null, handoverCodes: null });
    });

    it('driver starts offline and unapproved, never "online" by default', () => {
      const state = driverReducer(undefined, { type: 'unknown' });
      expect(state).toMatchObject({ isOnline: false, verificationStatus: null, offers: [], loaded: false });
    });
  });

  describe('@loadify/api-client Service', () => {
    it('configures and sets auth tokens properly', () => {
      const client = createApiClient('http://localhost:3000');
      expect(client.getAuthToken()).toBeNull();

      client.setAuthToken('jwt-test-token-123');
      expect(client.getAuthToken()).toBe('jwt-test-token-123');

      client.clearAuthToken();
      expect(client.getAuthToken()).toBeNull();
    });
  });
});
