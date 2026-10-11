import authReducer, { logout, setView, clearAuthError } from '../store/slices/authSlice.ts';
import bookingReducer, {
  setPickup,
  setDropoff,
  setSelectedVehicleId,
  selectOffer,
  resetBooking,
} from '../store/slices/bookingSlice.ts';
import driverReducer, { toggleOnlineStatus } from '../store/slices/driverSlice.ts';
import { AppView, BookingStatus } from '../types/types.ts';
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

  describe('bookingSlice Reducer', () => {
    it('updates pickup, dropoff and vehicle selection', () => {
      let state = bookingReducer(undefined, setPickup('Gulberg III, Lahore'));
      state = bookingReducer(state, setDropoff('DHA Phase 6, Lahore'));
      state = bookingReducer(state, setSelectedVehicleId('mini-truck'));

      expect(state.pickup).toBe('Gulberg III, Lahore');
      expect(state.dropoff).toBe('DHA Phase 6, Lahore');
      expect(state.selectedVehicleId).toBe('mini-truck');
    });

    it('handles offer selection and updates status to CONFIRMING_BOOKING', () => {
      const mockOffer = {
        id: 'driver-1',
        name: 'Tariq Mehmood',
        photoUrl: 'https://example.com/avatar.jpg',
        rating: 4.9,
        vehicleName: 'Mini Truck',
        licensePlate: 'LHR-7711',
        distanceAway: 2.1,
        eta: 8,
        fare: 1800,
        chatId: 'chat-1',
        loadingTeam: { hasTeam: true, teamSize: 2 },
      };

      const state = bookingReducer(undefined, selectOffer(mockOffer));
      expect(state.selectedOffer).toEqual(mockOffer);
      expect(state.status).toBe(BookingStatus.CONFIRMING_BOOKING);
    });

    it('resets booking to initial state', () => {
      let state = bookingReducer(undefined, setPickup('Model Town'));
      state = bookingReducer(state, resetBooking());
      expect(state.pickup).toBe('');
      expect(state.status).toBe(BookingStatus.INPUT);
    });
  });

  describe('driverSlice Reducer', () => {
    it('toggles driver online status', () => {
      const initial = driverReducer(undefined, { type: 'unknown' });
      expect(initial.isOnline).toBe(true);

      const toggled = driverReducer(initial, toggleOnlineStatus());
      expect(toggled.isOnline).toBe(false);

      const toggledBack = driverReducer(toggled, toggleOnlineStatus());
      expect(toggledBack.isOnline).toBe(true);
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

    it('handles backward-compatible fallback calculations', async () => {
      const client = createApiClient('http://localhost:3000');
      const drivers = await client.findDrivers('mini-truck', { type: 'now' }, 'move_only' as any, 'user-1');
      expect(Array.isArray(drivers)).toBe(true);
      expect(drivers.length).toBeGreaterThan(0);
      expect(drivers[0].fare).toBeGreaterThan(0);
    });
  });
});
