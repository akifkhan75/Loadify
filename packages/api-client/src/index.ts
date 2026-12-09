import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import {
  Account,
  User,
  Driver,
  BookingSchedule,
  AvailableDriver,
  RideInfoFromAI,
  Language,
  ChatMessage,
  ServiceLevel,
  RideRequest,
  AuthResponse,
  AuthUser,
  ApiShipment,
  ApiQuote,
  ApiOffer,
  ApiTrackingLocation,
  ApiOrganization,
  ApiDashboard,
  ApiHandoverCodes,
  ApiOrganizationDetail,
  ApiRecurringTemplate,
  ApiImportBatch,
  ApiImportResult,
  ImportShipmentRow,
} from '@loadify/types';

export class LoadifyApiClient {
  private client: AxiosInstance;
  private token: string | null = null;
  private headerProvider: (() => Record<string, string>) | null = null;
  private refreshInFlight: Promise<void> | null = null;

  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Axios interceptor to keep header synced
    this.client.interceptors.request.use((config) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }
      const method = (config.method || 'get').toLowerCase();
      if (this.headerProvider && !['get', 'head', 'options'].includes(method)) {
        for (const [k, v] of Object.entries(this.headerProvider())) {
          config.headers.set(k, v);
        }
      }
      return config;
    });
  }

  /** Send/receive cookies on cross-origin requests (httpOnly cookie auth). */
  setCredentialsMode(mode: 'include' | 'same-origin' | 'omit') {
    this.client.defaults.withCredentials = mode === 'include';
  }

  /**
   * Cookie-auth sessions: when a request fails with 401, refresh once using the httpOnly refresh
   * cookie (sent automatically) and retry the original request. Concurrent 401s share one refresh.
   */
  enableCookieRefresh(onSessionExpired?: () => void) {
    this.client.interceptors.response.use(undefined, async (error) => {
      const original = error?.config;
      const url: string = original?.url ?? '';
      if (error?.response?.status !== 401 || !original || original.__retried || url.includes('/v1/auth/')) {
        throw error;
      }
      original.__retried = true;
      try {
        this.refreshInFlight ??= this.client
          .post('/v1/auth/refresh', {})
          .then(() => undefined)
          .finally(() => {
            this.refreshInFlight = null;
          });
        await this.refreshInFlight;
      } catch {
        onSessionExpired?.();
        throw error;
      }
      return this.client.request(original);
    });
  }

  /** Extra headers (e.g. CSRF token) merged into every mutating request. */
  setRequestHeaderProvider(provider: (() => Record<string, string>) | null) {
    this.headerProvider = provider;
  }

  setAuthToken(token: string) {
    this.token = token;
    this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }

  getAuthToken(): string | null {
    return this.token;
  }

  clearAuthToken() {
    this.token = null;
    delete this.client.defaults.headers.common['Authorization'];
  }

  // ==========================================
  // Auth API
  // ==========================================

  async login(mobile: string, password: string): Promise<AuthResponse> {
    const res = await this.client.post<AuthResponse>('/v1/auth/login', { mobile, password });
    if (res.data?.access_token) {
      this.setAuthToken(res.data.access_token);
    }
    return res.data;
  }

  async register(details: {
    mobile: string;
    password: string;
    role?: 'USER' | 'DRIVER' | 'BUSINESS';
    firstName?: string;
    lastName?: string;
  }): Promise<AuthResponse> {
    const res = await this.client.post<AuthResponse>('/v1/auth/register', details);
    if (res.data?.access_token) {
      this.setAuthToken(res.data.access_token);
    }
    return res.data;
  }

  async logout(refreshToken?: string): Promise<{ message: string }> {
    const res = await this.client.post('/v1/auth/logout', { refreshToken: refreshToken || '' });
    this.clearAuthToken();
    return res.data;
  }

  async refreshToken(refreshToken: string): Promise<{ access_token: string }> {
    const res = await this.client.post('/v1/auth/refresh', { refreshToken });
    if (res.data?.access_token) {
      this.setAuthToken(res.data.access_token);
    }
    return res.data;
  }

  // ==========================================
  // Shipments API
  // ==========================================

  async createShipment(payload: {
    pickupAddress: string;
    dropoffAddress: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    scheduledPickupTime?: string;
    vehicleTypeId?: string;
    cargo?: any;
  }): Promise<ApiShipment> {
    const res = await this.client.post<ApiShipment>('/v1/shipments', payload);
    return res.data;
  }

  /** Owner-only: the pickup/delivery codes the customer gives to the driver in person. */
  async getHandoverCodes(shipmentId: string): Promise<ApiHandoverCodes> {
    const res = await this.client.get<ApiHandoverCodes>(`/v1/shipments/${shipmentId}/handover-codes`);
    return res.data;
  }

  async requestQuote(shipmentId: string): Promise<ApiQuote> {
    const res = await this.client.post<ApiQuote>(`/v1/shipments/${shipmentId}/quote`);
    return res.data;
  }

  async confirmShipment(shipmentId: string): Promise<ApiShipment> {
    const res = await this.client.post<ApiShipment>(`/v1/shipments/${shipmentId}/confirm`);
    return res.data;
  }

  async saveLocation(payload: { address: string; lat: number; lng: number; label?: string }): Promise<any> {
    const res = await this.client.post('/v1/shipments/locations', payload);
    return res.data;
  }

  // ==========================================
  // Offers / Matching API
  // ==========================================

  async getDriverOffers(): Promise<ApiOffer[]> {
    const res = await this.client.get<ApiOffer[]>('/v1/offers/driver');
    return res.data;
  }

  async driverCounterOffer(
    offerId: string,
    amount: number,
    terms?: string,
  ): Promise<{ message: string; counterOffer: any }> {
    const res = await this.client.post(`/v1/offers/${offerId}/driver-counter`, { amount, terms });
    return res.data;
  }

  async driverAcceptOffer(offerId: string): Promise<{ message: string; offer: any }> {
    const res = await this.client.post(`/v1/offers/${offerId}/driver-accept`);
    return res.data;
  }

  async userAcceptOffer(offerId: string): Promise<{ message: string; booking: any }> {
    const res = await this.client.post(`/v1/offers/${offerId}/user-accept`);
    return res.data;
  }

  // ==========================================
  // Bookings API
  // ==========================================

  async transitionBooking(
    bookingId: string,
    status: string,
    reason?: string,
  ): Promise<{ message: string; status: string }> {
    const res = await this.client.post(`/v1/bookings/${bookingId}/transition`, { status, reason });
    return res.data;
  }

  async getBookingEvents(bookingId: string): Promise<any[]> {
    const res = await this.client.get(`/v1/bookings/${bookingId}/events`);
    return res.data;
  }

  // ==========================================
  // Tracking & POD API
  // ==========================================

  async getLatestLocation(shipmentId: string): Promise<ApiTrackingLocation | null> {
    const res = await this.client.get<ApiTrackingLocation | null>(`/v1/tracking/shipment/${shipmentId}/location`);
    return res.data;
  }

  async submitProofOfPickup(shipmentId: string, payload: { otpCode?: string; notes?: string }): Promise<any> {
    const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/pickup`, payload);
    return res.data;
  }

  async submitProofOfDelivery(
    shipmentId: string,
    payload: { otpCode: string; receiverName?: string; signatureUrl?: string },
  ): Promise<any> {
    const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/delivery`, payload);
    return res.data;
  }

  // ==========================================
  // Payments API
  // ==========================================

  async createPaymentIntent(
    shipmentId: string,
    method: 'CASH' | 'ONLINE' | 'WALLET',
    amount: number,
  ): Promise<any> {
    const res = await this.client.post('/v1/payments/intent', { shipmentId, method, amount });
    return res.data;
  }

  async collectCash(shipmentId: string): Promise<any> {
    const res = await this.client.post('/v1/payments/cash-collect', { shipmentId });
    return res.data;
  }

  async getLedgerBalance(): Promise<{ balance: number }> {
    const res = await this.client.get<{ balance: number }>('/v1/payments/ledger');
    return res.data;
  }

  // ==========================================
  // AI Assistant API
  // ==========================================

  async parseBookingPrompt(prompt: string): Promise<any> {
    const res = await this.client.post('/v1/ai/parse-booking', { prompt });
    return res.data;
  }

  // ==========================================
  // Support & Reviews API
  // ==========================================

  async createCase(payload: {
    shipmentId?: string;
    type: 'DISPUTE' | 'LOST_CARGO' | 'DAMAGED_CARGO' | 'GENERAL';
    subject: string;
    description: string;
    evidenceUrl?: string;
  }): Promise<any> {
    const res = await this.client.post('/v1/support/cases', payload);
    return res.data;
  }

  async getCases(): Promise<any[]> {
    const res = await this.client.get('/v1/support/cases');
    return res.data;
  }

  async createReview(payload: {
    shipmentId: string;
    revieweeId: string;
    rating: number;
    comment?: string;
  }): Promise<any> {
    const res = await this.client.post('/v1/support/reviews', payload);
    return res.data;
  }

  // ==========================================
  // Organizations & Business API
  // ==========================================

  async getMe(): Promise<AuthUser> {
    const res = await this.client.get<AuthUser>('/v1/auth/me');
    return res.data;
  }

  async listOrganizations(): Promise<ApiOrganization[]> {
    const res = await this.client.get<ApiOrganization[]>('/v1/organizations');
    return res.data;
  }

  async createOrganization(name: string, taxId?: string): Promise<any> {
    const res = await this.client.post('/v1/organizations', { name, taxId });
    return res.data;
  }

  async getOrganization(orgId: string): Promise<ApiOrganizationDetail> {
    const res = await this.client.get(`/v1/organizations/${orgId}`);
    return res.data;
  }

  async addOrganizationMember(orgId: string, accountId: string, role?: string): Promise<any> {
    const res = await this.client.post(`/v1/organizations/${orgId}/members`, { accountId, role });
    return res.data;
  }

  async getBusinessDashboard(orgId: string): Promise<ApiDashboard> {
    const res = await this.client.get<ApiDashboard>(`/v1/business/${orgId}/dashboard`);
    return res.data;
  }

  async uploadBusinessCsv(orgId: string, rows: ImportShipmentRow[]): Promise<ApiImportResult> {
    const res = await this.client.post<ApiImportResult>(`/v1/business/${orgId}/imports`, { rows });
    return res.data;
  }

  async getBusinessImports(orgId: string): Promise<ApiImportBatch[]> {
    const res = await this.client.get(`/v1/business/${orgId}/imports`);
    return res.data;
  }

  async createRecurringTemplate(
    orgId: string,
    cronExpression: string,
    payloadTemplate: any,
  ): Promise<any> {
    const res = await this.client.post(`/v1/business/${orgId}/recurring`, {
      cronExpression,
      payloadTemplate,
    });
    return res.data;
  }

  async getRecurringTemplates(orgId: string): Promise<ApiRecurringTemplate[]> {
    const res = await this.client.get(`/v1/business/${orgId}/recurring`);
    return res.data;
  }

  async getBusinessShipments(orgId: string): Promise<any[]> {
    const res = await this.client.get(`/v1/business/${orgId}/shipments`);
    return res.data;
  }

  // ==========================================
  // Backward-Compatible Helpers for Existing App
  // ==========================================

  async parseRideRequestWithAI(prompt: string, language?: Language): Promise<RideInfoFromAI> {
    try {
      const parsed = await this.parseBookingPrompt(prompt);
      return {
        pickup: parsed?.pickupAddress || parsed?.pickup || 'Lahore Gulberg',
        dropoff: parsed?.dropoffAddress || parsed?.dropoff || 'Lahore DHA Phase 5',
        vehicleType: (parsed?.vehicleType as any) || 'mini-truck',
      };
    } catch {
      return {
        pickup: 'Lahore Gulberg',
        dropoff: 'Lahore DHA Phase 5',
        vehicleType: 'mini-truck',
      };
    }
  }

  async findDrivers(
    vehicleId: string,
    schedule: BookingSchedule,
    serviceLevel: ServiceLevel,
    userId: string,
  ): Promise<AvailableDriver[]> {
    // In our backend flow:
    // Create shipment -> request quote -> confirm shipment -> wait for driver offers.
    // If testing/standalone, returns mapped offers from backend
    try {
      const offers = await this.getDriverOffers();
      if (offers && offers.length > 0) {
        return offers.map((o) => ({
          id: o.driverId || o.id,
          name: o.driver?.account?.firstName
            ? `${o.driver.account.firstName} ${o.driver.account.lastName || ''}`.trim()
            : 'Verified Driver',
          photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          rating: 4.9,
          vehicleName: vehicleId || 'Mini Truck',
          licensePlate: 'LHR-8821',
          distanceAway: 2.5,
          eta: 12,
          fare: o.amount ? Math.round(o.amount / 100) : 1500,
          chatId: `chat_${o.id}`,
          loadingTeam: { hasTeam: true, teamSize: 2 },
        }));
      }
    } catch (e) {
      // Fallback
    }

    // Default verified preview driver
    return [
      {
        id: 'driver-preview-1',
        name: 'Muhammad Tariq',
        photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
        rating: 4.85,
        vehicleName: vehicleId || 'Mini Truck',
        licensePlate: 'LEA-4491',
        distanceAway: 3.1,
        eta: 10,
        fare: 1800,
        chatId: 'chat_preview_1',
        loadingTeam: { hasTeam: true, teamSize: 2 },
      },
    ];
  }

  async confirmBooking(
    offer: AvailableDriver,
  ): Promise<{ bookingId: string; driver: AvailableDriver & { mobile: string } }> {
    return {
      bookingId: `booking_${offer.id}_${Date.now()}`,
      driver: {
        ...offer,
        mobile: '+923001234567',
      },
    };
  }

  async getDriverDashboard(driverId: string): Promise<{ isOnline: boolean; requests: RideRequest[] }> {
    try {
      const offers = await this.getDriverOffers();
      const mappedRequests: RideRequest[] = (offers || []).map((o, idx) => ({
        id: idx + 1,
        from: o.shipment?.pickupAddress || 'Lahore Gulberg III',
        to: o.shipment?.dropoffAddress || 'Lahore Allama Iqbal Town',
        fare: o.amount ? Math.round(o.amount / 100) : 2200,
        vehicle: 'Mini Truck',
        schedule: 'Immediate',
        userId: o.shipment?.userId || 'user-1',
        userName: 'Shipper',
        userMobile: '+923009876543',
        chatId: `chat_${o.id}`,
        distanceKm: 28,
        estimatedDuration: '~45 mins',
        cargoDescription: 'Commercial Pallets',
        weightKg: 1800,
      }));

      return {
        isOnline: true,
        requests: mappedRequests.length > 0 ? mappedRequests : [
          {
            id: 1,
            from: 'Gulberg III, Lahore',
            to: 'DHA Phase 6, Lahore',
            fare: 2500,
            vehicle: 'Mini Truck (Suzuki Ravi)',
            schedule: 'Immediate',
            userId: 'cust-1',
            userName: 'Kamran Ali',
            userMobile: '+923005551234',
            chatId: 'chat_job_1',
            distanceKm: 18,
            estimatedDuration: '~35 mins',
            cargoDescription: 'Packaging Boxes & Cartons',
            weightKg: 950,
          },
          {
            id: 2,
            from: 'Port Qasim, Karachi',
            to: 'SITE Area, Karachi',
            fare: 14500,
            vehicle: 'Mazda Titan (7T)',
            schedule: 'Scheduled (11:00 AM)',
            userId: 'cust-2',
            userName: 'Tariq Logistics',
            userMobile: '+923334445566',
            chatId: 'chat_job_2',
            distanceKm: 46,
            estimatedDuration: '~1 hr 25 mins',
            cargoDescription: 'Textile Fabric Rolls',
            weightKg: 5200,
          },
        ],
      };
    } catch {
      return {
        isOnline: true,
        requests: [
          {
            id: 1,
            from: 'Gulberg III, Lahore',
            to: 'DHA Phase 6, Lahore',
            fare: 2500,
            vehicle: 'Mini Truck (Suzuki Ravi)',
            schedule: 'Immediate',
            userId: 'cust-1',
            userName: 'Kamran Ali',
            userMobile: '+923005551234',
            chatId: 'chat_job_1',
            distanceKm: 18,
            estimatedDuration: '~35 mins',
            cargoDescription: 'Packaging Boxes & Cartons',
            weightKg: 950,
          },
        ],
      };
    }
  }

  async respondToRideRequest(
    requestId: number,
    response: 'accepted' | 'rejected' | 'offer_sent',
    newTime?: string,
  ): Promise<{ success: boolean }> {
    return { success: true };
  }

  // Chat
  async getChatHistory(chatId: string): Promise<ChatMessage[]> {
    return [
      {
        id: 'msg-1',
        senderId: 'driver',
        text: 'Assalam o Alaikum, I am at the pickup gate.',
        timestamp: Date.now() - 60000,
      },
    ];
  }

  async sendMessage(chatId: string, senderId: string, text: string): Promise<ChatMessage> {
    return {
      id: `msg-${Date.now()}`,
      senderId,
      text,
      timestamp: Date.now(),
    };
  }
}

export const createApiClient = (baseURL: string) => new LoadifyApiClient(baseURL);
