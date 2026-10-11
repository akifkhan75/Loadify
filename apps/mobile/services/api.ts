import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createApiClient, LoadifyApiClient } from '@loadify/api-client';

declare const process: any;

const API_PORT = 3000;
const defaultBaseUrl =
  Platform.OS === 'android' ? `http://10.0.2.2:${API_PORT}` : `http://localhost:${API_PORT}`;

export const BASE_URL =
  (typeof process !== 'undefined' && (process?.env?.EXPO_PUBLIC_API_URL || process?.env?.API_URL)) ||
  defaultBaseUrl;

export const client: LoadifyApiClient = createApiClient(BASE_URL);

export const TOKEN_STORAGE_KEY = '@loadify_access_token';
export const USER_STORAGE_KEY = '@loadify_user_profile';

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

export async function persistApiSession(token: string, user?: any): Promise<void> {
  try {
    client.setAuthToken(token);
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (user) {
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
  } catch (err) {
    console.warn('Failed to persist session:', err);
  }
}

export async function clearApiSession(): Promise<void> {
  try {
    client.clearAuthToken();
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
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

// Shipments & Booking exports
export const createShipment = client.createShipment.bind(client);
export const requestQuote = client.requestQuote.bind(client);
export const confirmShipment = client.confirmShipment.bind(client);
export const parseBookingPrompt = client.parseBookingPrompt.bind(client);
export const parseRideRequestWithAI = client.parseRideRequestWithAI.bind(client);
export const findDrivers = client.findDrivers.bind(client);
export const confirmBooking = client.confirmBooking.bind(client);

// Driver & Offers exports
export const getDriverOffers = client.getDriverOffers.bind(client);
export const driverAcceptOffer = client.driverAcceptOffer.bind(client);
export const driverCounterOffer = client.driverCounterOffer.bind(client);
export const userAcceptOffer = client.userAcceptOffer.bind(client);
export const getDriverDashboard = client.getDriverDashboard.bind(client);
export const respondToRideRequest = client.respondToRideRequest.bind(client);

// Tracking & POD exports
export const getLatestLocation = client.getLatestLocation.bind(client);
export const submitProofOfPickup = client.submitProofOfPickup.bind(client);
export const submitProofOfDelivery = client.submitProofOfDelivery.bind(client);

// Payments exports
export const collectCash = client.collectCash.bind(client);
export const getLedgerBalance = client.getLedgerBalance.bind(client);

// Support & Reviews exports
export const createReview = client.createReview.bind(client);
export const createCase = client.createCase.bind(client);

// Chat exports
export const getChatHistory = client.getChatHistory.bind(client);
export const sendMessage = client.sendMessage.bind(client);
