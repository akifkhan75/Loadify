import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createApiClient, LoadifyApiClient } from '@loadify/api-client';
import { resolveApiConfig } from './config.ts';

declare const process: any;

const configured =
  typeof process !== 'undefined' ? process?.env?.EXPO_PUBLIC_API_URL || process?.env?.API_URL : undefined;

const config = resolveApiConfig(configured, Platform.OS);

/** REST base URL (includes the /api prefix). */
export const BASE_URL = config.baseUrl;
/** Bare origin for the websocket gateway. */
export const SOCKET_URL = config.origin;

export const client: LoadifyApiClient = createApiClient(BASE_URL);

export const TOKEN_STORAGE_KEY = '@loadify_access_token';
export const USER_STORAGE_KEY = '@loadify_user_profile';
export const REFRESH_STORAGE_KEY = '@loadify_refresh_token';

/** Set by the app so an expired session sends the user back to sign-in. */
let onSessionExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (fn: (() => void) | null) => { onSessionExpired = fn; };

client.enableBearerRefresh({
  getRefreshToken: () => AsyncStorage.getItem(REFRESH_STORAGE_KEY),
  onTokens: async ({ access_token, refresh_token }) => {
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, access_token);
    await AsyncStorage.setItem(REFRESH_STORAGE_KEY, refresh_token);
  },
  onSessionExpired: () => { onSessionExpired?.(); },
});

// Session persistence helpers
export async function initializeApiSession(): Promise<string | null> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      client.setAuthToken(token);
      return token;
    }
  } catch (err) {
    console.warn('Failed to load session token:', err);
  }
  return null;
}

export async function persistApiSession(token: string, user?: any, refreshToken?: string): Promise<void> {
  try {
    client.setAuthToken(token);
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (refreshToken) await AsyncStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
    if (user) {
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
  } catch (err) {
    console.warn('Failed to persist session:', err);
  }
}

export async function clearApiSession(): Promise<void> {
  try {
    // Revoke the server session too (best effort) so the tokens are dead even if copied off the device.
    const refresh = await AsyncStorage.getItem(REFRESH_STORAGE_KEY).catch(() => null);
    if (refresh) await client.logout(refresh).catch(() => undefined);
    client.clearAuthToken();
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    await AsyncStorage.removeItem(REFRESH_STORAGE_KEY);
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear session:', err);
  }
}

// Auth API exports
export const login = client.login.bind(client);
export const signup = client.register.bind(client);
export const logout = client.logout.bind(client);
export const updateAccount = async (_accountId: string, updates: any): Promise<any> => {
  return updates;
};

// Customer journey
export const createShipment = client.createShipment.bind(client);
export const requestQuote = client.requestQuote.bind(client);
export const confirmShipment = client.confirmShipment.bind(client);
export const getVehicleCategories = client.getVehicleCategories.bind(client);
export const getMyShipments = client.getMyShipments.bind(client);
export const getMyShipment = client.getMyShipment.bind(client);
export const getShipmentOffers = client.getShipmentOffers.bind(client);
export const userAcceptOffer = client.userAcceptOffer.bind(client);
export const getHandoverCodes = client.getHandoverCodes.bind(client);
export const parseBookingPrompt = client.parseBookingPrompt.bind(client);

// Driver journey
export const getDriverDashboard = client.getDriverDashboard.bind(client);
export const setDriverOnline = client.setDriverOnline.bind(client);
export const getMyVerificationDocuments = client.getMyVerificationDocuments.bind(client);
export const getDriverOpenOffers = client.getDriverOpenOffers.bind(client);
export const getDriverJobs = client.getDriverJobs.bind(client);
export const driverAcceptOffer = client.driverAcceptOffer.bind(client);
export const driverCounterOffer = client.driverCounterOffer.bind(client);
export const transitionBooking = client.transitionBooking.bind(client);

// Tracking & proof of pickup/delivery
export const getLatestLocation = client.getLatestLocation.bind(client);
export const submitProofOfPickup = client.submitProofOfPickup.bind(client);
export const submitProofOfDelivery = client.submitProofOfDelivery.bind(client);

// Payments
export const createPaymentIntent = client.createPaymentIntent.bind(client);
export const collectCash = client.collectCash.bind(client);
export const getLedgerBalance = client.getLedgerBalance.bind(client);

// Support, reviews and chat
export const createReview = client.createReview.bind(client);
export const createCase = client.createCase.bind(client);
export const getChatMessages = client.getChatMessages.bind(client);
export const sendChatMessage = client.sendChatMessage.bind(client);
