import axios from 'axios';
export class LoadifyApiClient {
    client;
    token = null;
    headerProvider = null;
    refreshInFlight = null;
    constructor(baseURL) {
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
    setCredentialsMode(mode) {
        this.client.defaults.withCredentials = mode === 'include';
    }
    /**
     * Cookie-auth sessions: when a request fails with 401, refresh once using the httpOnly refresh
     * cookie (sent automatically) and retry the original request. Concurrent 401s share one refresh.
     */
    enableCookieRefresh(onSessionExpired) {
        this.client.interceptors.response.use(undefined, async (error) => {
            const original = error?.config;
            const url = original?.url ?? '';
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
            }
            catch {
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
    enableBearerRefresh(opts) {
        this.client.interceptors.response.use(undefined, async (error) => {
            const original = error?.config;
            const url = original?.url ?? '';
            if (error?.response?.status !== 401 || !original || original.__retried || url.includes('/v1/auth/')) {
                throw error;
            }
            original.__retried = true;
            try {
                this.refreshInFlight ??= (async () => {
                    const refresh = await opts.getRefreshToken();
                    if (!refresh)
                        throw new Error('No refresh token');
                    const res = await this.client.post('/v1/auth/refresh', { refreshToken: refresh });
                    this.setAuthToken(res.data.access_token);
                    await opts.onTokens(res.data);
                })().finally(() => {
                    this.refreshInFlight = null;
                });
                await this.refreshInFlight;
            }
            catch {
                opts.onSessionExpired?.();
                throw error;
            }
            original.headers && delete original.headers.Authorization;
            return this.client.request(original);
        });
    }
    /** Extra headers (e.g. CSRF token) merged into every mutating request. */
    setRequestHeaderProvider(provider) {
        this.headerProvider = provider;
    }
    setAuthToken(token) {
        this.token = token;
        this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    getAuthToken() {
        return this.token;
    }
    clearAuthToken() {
        this.token = null;
        delete this.client.defaults.headers.common['Authorization'];
    }
    // ==========================================
    // Auth API
    // ==========================================
    async login(mobile, password) {
        const res = await this.client.post('/v1/auth/login', { mobile, password });
        if (res.data?.access_token) {
            this.setAuthToken(res.data.access_token);
        }
        return res.data;
    }
    async register(details) {
        const res = await this.client.post('/v1/auth/register', details);
        if (res.data?.access_token) {
            this.setAuthToken(res.data.access_token);
        }
        return res.data;
    }
    async logout(refreshToken) {
        const res = await this.client.post('/v1/auth/logout', { refreshToken: refreshToken || '' });
        this.clearAuthToken();
        return res.data;
    }
    async refreshToken(refreshToken) {
        const res = await this.client.post('/v1/auth/refresh', { refreshToken });
        if (res.data?.access_token) {
            this.setAuthToken(res.data.access_token);
        }
        return res.data;
    }
    // ==========================================
    // Shipments API
    // ==========================================
    async createShipment(payload) {
        const res = await this.client.post('/v1/shipments', payload);
        return res.data;
    }
    async getVehicleCategories() {
        const res = await this.client.get('/v1/shipments/vehicle-categories');
        return res.data;
    }
    /** The caller's own shipments, newest first. */
    async getMyShipments() {
        const res = await this.client.get('/v1/shipments');
        return res.data;
    }
    async getMyShipment(shipmentId) {
        const res = await this.client.get(`/v1/shipments/${shipmentId}`);
        return res.data;
    }
    /** Driver offers on the caller's shipment (owner only). */
    async getShipmentOffers(shipmentId) {
        const res = await this.client.get(`/v1/shipments/${shipmentId}/offers`);
        return res.data;
    }
    /** Owner-only: the pickup/delivery codes the customer gives to the driver in person. */
    async getHandoverCodes(shipmentId) {
        const res = await this.client.get(`/v1/shipments/${shipmentId}/handover-codes`);
        return res.data;
    }
    async requestQuote(shipmentId) {
        const res = await this.client.post(`/v1/shipments/${shipmentId}/quote`);
        return res.data;
    }
    async confirmShipment(shipmentId) {
        const res = await this.client.post(`/v1/shipments/${shipmentId}/confirm`);
        return res.data;
    }
    async getSavedLocations() {
        const res = await this.client.get('/v1/shipments/locations');
        return res.data;
    }
    async deleteSavedLocation(id) {
        const res = await this.client.delete(`/v1/shipments/locations/${id}`);
        return res.data;
    }
    async saveLocation(payload) {
        const res = await this.client.post('/v1/shipments/locations', payload);
        return res.data;
    }
    // ==========================================
    // Offers / Matching API
    // ==========================================
    async getDriverOffers() {
        const res = await this.client.get('/v1/offers/driver');
        return res.data;
    }
    /** Offers this driver can still act on (pending or countered, not expired). */
    async getDriverOpenOffers() {
        const res = await this.client.get('/v1/driver/offers');
        return res.data;
    }
    /** The driver's assigned shipments: active ones plus the most recent finished ones. */
    async getDriverJobs() {
        const res = await this.client.get('/v1/driver/jobs');
        return res.data;
    }
    async getDriverDashboard() {
        const res = await this.client.get('/v1/driver/dashboard');
        return res.data;
    }
    /** The caller's submitted verification documents and their review status. */
    async getMyVerificationDocuments() {
        const res = await this.client.get('/v1/verifications/me');
        return res.data;
    }
    /** Only approved drivers may go online; the server refuses otherwise. */
    async setDriverOnline(isOnline) {
        const res = await this.client.patch('/v1/driver/status', { isOnline });
        return res.data;
    }
    /** `amount` is integer minor units. `proposedSchedule` is an ISO-8601 instant. */
    async driverCounterOffer(offerId, amount, terms, proposedSchedule) {
        const res = await this.client.post(`/v1/offers/${offerId}/driver-counter`, { amount, terms, proposedSchedule });
        return res.data;
    }
    /** Resolves with the assigned shipment (never including handover codes). */
    async driverAcceptOffer(offerId) {
        const res = await this.client.post(`/v1/offers/${offerId}/driver-accept`);
        return res.data;
    }
    /** Resolves with the assigned shipment; read the codes via getHandoverCodes. */
    async userAcceptOffer(offerId) {
        const res = await this.client.post(`/v1/offers/${offerId}/user-accept`);
        return res.data;
    }
    // ==========================================
    // Bookings API
    // ==========================================
    async transitionBooking(bookingId, status, reason) {
        const res = await this.client.post(`/v1/bookings/${bookingId}/transition`, { status, reason });
        return res.data;
    }
    async getBookingEvents(bookingId) {
        const res = await this.client.get(`/v1/bookings/${bookingId}/events`);
        return res.data;
    }
    // ==========================================
    // Tracking & POD API
    // ==========================================
    async getLatestLocation(shipmentId) {
        const res = await this.client.get(`/v1/tracking/shipment/${shipmentId}/location`);
        return res.data;
    }
    async submitProofOfPickup(shipmentId, payload) {
        const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/pickup`, payload);
        return res.data;
    }
    async submitProofOfDelivery(shipmentId, payload) {
        const res = await this.client.post(`/v1/tracking/shipment/${shipmentId}/pod/delivery`, payload);
        return res.data;
    }
    // ==========================================
    // Payments API
    // ==========================================
    /** `amount` is optional and only compared against the server's own fare; it is never trusted. */
    async createPaymentIntent(shipmentId, method, amount) {
        const res = await this.client.post('/v1/payments/intent', { shipmentId, method, amount });
        return res.data;
    }
    async collectCash(shipmentId) {
        const res = await this.client.post('/v1/payments/cash-collect', { shipmentId });
        return res.data;
    }
    async getLedgerBalance() {
        const res = await this.client.get('/v1/payments/ledger');
        return res.data;
    }
    // ==========================================
    // AI Assistant API
    // ==========================================
    async parseBookingPrompt(prompt) {
        const res = await this.client.post('/v1/ai/parse-booking', { prompt });
        return res.data;
    }
    // ==========================================
    // Support & Reviews API
    // ==========================================
    async createCase(payload) {
        const res = await this.client.post('/v1/support/cases', payload);
        return res.data;
    }
    async getCases() {
        const res = await this.client.get('/v1/support/cases');
        return res.data;
    }
    async createReview(payload) {
        const res = await this.client.post('/v1/support/reviews', payload);
        return res.data;
    }
    // ==========================================
    // Organizations & Business API
    // ==========================================
    async getMe() {
        const res = await this.client.get('/v1/auth/me');
        return res.data;
    }
    async listOrganizations() {
        const res = await this.client.get('/v1/organizations');
        return res.data;
    }
    async createOrganization(name, taxId) {
        const res = await this.client.post('/v1/organizations', { name, taxId });
        return res.data;
    }
    async getOrganization(orgId) {
        const res = await this.client.get(`/v1/organizations/${orgId}`);
        return res.data;
    }
    async addOrganizationMember(orgId, accountId, role) {
        const res = await this.client.post(`/v1/organizations/${orgId}/members`, { accountId, role });
        return res.data;
    }
    async getBusinessDashboard(orgId) {
        const res = await this.client.get(`/v1/business/${orgId}/dashboard`);
        return res.data;
    }
    async uploadBusinessCsv(orgId, rows) {
        const res = await this.client.post(`/v1/business/${orgId}/imports`, { rows });
        return res.data;
    }
    async getBusinessImports(orgId) {
        const res = await this.client.get(`/v1/business/${orgId}/imports`);
        return res.data;
    }
    async createRecurringTemplate(orgId, cronExpression, payloadTemplate) {
        const res = await this.client.post(`/v1/business/${orgId}/recurring`, {
            cronExpression,
            payloadTemplate,
        });
        return res.data;
    }
    async getRecurringTemplates(orgId) {
        const res = await this.client.get(`/v1/business/${orgId}/recurring`);
        return res.data;
    }
    async getBusinessShipments(orgId) {
        const res = await this.client.get(`/v1/business/${orgId}/shipments`);
        return res.data;
    }
    // ==========================================
    // Chat API (participants of the shipment only)
    // ==========================================
    async getChatMessages(chatId) {
        const res = await this.client.get(`/v1/chat/${chatId}`);
        return res.data;
    }
    async sendChatMessage(chatId, text) {
        const res = await this.client.post(`/v1/chat/${chatId}/message`, { text });
        return res.data;
    }
}
export const createApiClient = (baseURL) => new LoadifyApiClient(baseURL);
