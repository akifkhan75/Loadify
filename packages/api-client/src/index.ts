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
  ApiCustomerShipment,
  ApiShipmentOffer,
  ApiDriverJob,
  ApiDriverOpenOffer,
  ApiChatMessage,
  ApiVerificationDocument,
  ApiDashboardShipment,
  ApiSavedLocation,
  ApiVehicleCategory,
  ApiParsedBooking,
  CreateShipmentInput,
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

  /**
   * Bearer-token sessions (mobile): when a request fails with 401, exchange the stored refresh token for a new
   * pair once, hand both to `onTokens` for persistence, and retry. Concurrent 401s share one refresh, because the
   * server rotates refresh tokens and treats reuse of an old one as theft (it revokes every session).
   */
  enableBearerRefresh(opts: {
    getRefreshToken: () => Promise<string | null> | string | null;
    onTokens: (tokens: { access_token: string; refresh_token: string }) => Promise<void> | void;
    onSessionExpired?: () => void;
  }) {
    this.client.interceptors.response.use(undefined, async (error) => {
      const original = error?.config;
      const url: string = original?.url ?? '';
      if (error?.response?.status !== 401 || !original || original.__retried || url.includes('/v1/auth/')) {
        throw error;
      }
      original.__retried = true;
      try {
        this.refreshInFlight ??= (async () => {
          const refresh = await opts.getRefreshToken();
          if (!refresh) throw new Error('No refresh token');
          const res = await this.client.post<{ access_token: string; refresh_token: string }>('/v1/auth/refresh', { refreshToken: refresh });
          this.setAuthToken(res.data.access_token);
          await opts.onTokens(res.data);
        })().finally(() => {
          this.refreshInFlight = null;
        });
        await this.refreshInFlight;
      } catch {
        opts.onSessionExpired?.();
        throw error;
      }
      original.headers && delete original.headers.Authorization;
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

  async createShipment(payload: CreateShipmentInput): Promise<ApiShipment> {
    const res = await this.client.post<ApiShipment>('/v1/shipments', payload);
    return res.data;
  }

  async getVehicleCategories(): Promise<ApiVehicleCategory[]> {
    const res = await this.client.get<ApiVehicleCategory[]>('/v1/shipments/vehicle-categories');
    return res.data;
  }

  /** The caller's own shipments, newest first. */
  async getMyShipments(): Promise<ApiCustomerShipment[]> {
    const res = await this.client.get<ApiCustomerShipment[]>('/v1/shipments');
    return res.data;
  }

  async getMyShipment(shipmentId: string): Promise<ApiCustomerShipment> {
    const res = await this.client.get<ApiCustomerShipment>(`/v1/shipments/${shipmentId}`);
    return res.data;
  }

  /** Driver offers on the caller's shipment (owner only). */
  async getShipmentOffers(shipmentId: string): Promise<ApiShipmentOffer[]> {
    const res = await this.client.get<ApiShipmentOffer[]>(`/v1/shipments/${shipmentId}/offers`);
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

  async getSavedLocations(): Promise<ApiSavedLocation[]> {
    const res = await this.client.get<ApiSavedLocation[]>('/v1/shipments/locations');
    return res.data;
  }

  async deleteSavedLocation(id: string): Promise<{ deleted: boolean }> {
    const res = await this.client.delete<{ deleted: boolean }>(`/v1/shipments/locations/${id}`);
    return res.data;
  }

  async saveLocation(payload: { name: string; lat: number; lng: number; address?: string }): Promise<any> {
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

  /** Offers this driver can still act on (pending or countered, not expired). */
  async getDriverOpenOffers(): Promise<ApiDriverOpenOffer[]> {
    const res = await this.client.get<ApiDriverOpenOffer[]>('/v1/driver/offers');
    return res.data;
  }

  /** The driver's assigned shipments: active ones plus the most recent finished ones. */
  async getDriverJobs(): Promise<{ active: ApiDriverJob[]; recent: ApiDriverJob[] }> {
    const res = await this.client.get<{ active: ApiDriverJob[]; recent: ApiDriverJob[] }>('/v1/driver/jobs');
    return res.data;
  }

  async getDriverDashboard(): Promise<{ isOnline: boolean; verificationStatus: string | null }> {
    const res = await this.client.get<{ isOnline: boolean; verificationStatus: string | null }>('/v1/driver/dashboard');
    return res.data;
  }

  /** The caller's submitted verification documents and their review status. */
  async getMyVerificationDocuments(): Promise<ApiVerificationDocument[]> {
    const res = await this.client.get<ApiVerificationDocument[]>('/v1/verifications/me');
    return res.data;
  }

  /** Only approved drivers may go online; the server refuses otherwise. */
  async setDriverOnline(isOnline: boolean): Promise<{ isOnline: boolean }> {
    const res = await this.client.patch<{ isOnline: boolean }>('/v1/driver/status', { isOnline });
    return res.data;
  }

  /** `amount` is integer minor units. `proposedSchedule` is an ISO-8601 instant. */
  async driverCounterOffer(
    offerId: string,
    amount: number,
    terms?: string,
    proposedSchedule?: string,
  ): Promise<unknown> {
    const res = await this.client.post(`/v1/offers/${offerId}/driver-counter`, { amount, terms, proposedSchedule });
    return res.data;
  }

  /** Resolves with the assigned shipment (never including handover codes). */
  async driverAcceptOffer(offerId: string): Promise<{ id: string; status: string }> {
    const res = await this.client.post(`/v1/offers/${offerId}/driver-accept`);
    return res.data;
  }

  /** Resolves with the assigned shipment; read the codes via getHandoverCodes. */
  async userAcceptOffer(offerId: string): Promise<{ id: string; status: string }> {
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
  ): Promise<{ id: string; status: string }> {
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

  async submitProofOfPickup(shipmentId: string, payload: { otpCode?: string; notes?: string; photos?: string[] }): Promise<any> {
    const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/pickup`, payload);
    return res.data;
  }

  async submitProofOfDelivery(
    shipmentId: string,
    payload: { otpCode: string; notes?: string; photos?: string[]; signatureUrl?: string },
  ): Promise<any> {
    const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/delivery`, payload);
    return res.data;
  }

  // ==========================================
  // Payments API
  // ==========================================

  /** `amount` is optional and only compared against the server's own fare; it is never trusted. */
  async createPaymentIntent(
    shipmentId: string,
    method: 'CASH' | 'ONLINE',
    amount?: number,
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

  async parseBookingPrompt(prompt: string): Promise<ApiParsedBooking> {
    const res = await this.client.post<ApiParsedBooking>('/v1/ai/parse-booking', { prompt });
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

  async getBusinessShipments(orgId: string): Promise<ApiDashboardShipment[]> {
    const res = await this.client.get<ApiDashboardShipment[]>(`/v1/business/${orgId}/shipments`);
    return res.data;
  }

  // ==========================================
  // Chat API (participants of the shipment only)
  // ==========================================

  async getChatMessages(chatId: string): Promise<ApiChatMessage[]> {
    const res = await this.client.get<ApiChatMessage[]>(`/v1/chat/${chatId}`);
    return res.data;
  }

  async sendChatMessage(chatId: string, text: string): Promise<ApiChatMessage> {
    const res = await this.client.post<ApiChatMessage>(`/v1/chat/${chatId}/message`, { text });
    return res.data;
  }
}

export const createApiClient = (baseURL: string) => new LoadifyApiClient(baseURL);
