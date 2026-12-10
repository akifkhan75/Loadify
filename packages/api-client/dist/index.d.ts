import { AuthResponse, AuthUser, ApiShipment, ApiQuote, ApiOffer, ApiTrackingLocation, ApiOrganization, ApiDashboard, ApiHandoverCodes, ApiOrganizationDetail, ApiRecurringTemplate, ApiImportBatch, ApiImportResult, ImportShipmentRow, ApiCustomerShipment, ApiShipmentOffer, ApiDriverJob, ApiDriverOpenOffer, ApiChatMessage, ApiVerificationDocument, ApiDashboardShipment, ApiSavedLocation, ApiVehicleCategory, ApiParsedBooking, CreateShipmentInput } from '@loadify/types';
export declare class LoadifyApiClient {
    private client;
    private token;
    private headerProvider;
    private refreshInFlight;
    constructor(baseURL: string);
    /** Send/receive cookies on cross-origin requests (httpOnly cookie auth). */
    setCredentialsMode(mode: 'include' | 'same-origin' | 'omit'): void;
    /**
     * Cookie-auth sessions: when a request fails with 401, refresh once using the httpOnly refresh
     * cookie (sent automatically) and retry the original request. Concurrent 401s share one refresh.
     */
    enableCookieRefresh(onSessionExpired?: () => void): void;
    /**
     * Bearer-token sessions (mobile): when a request fails with 401, exchange the stored refresh token for a new
     * pair once, hand both to `onTokens` for persistence, and retry. Concurrent 401s share one refresh, because the
     * server rotates refresh tokens and treats reuse of an old one as theft (it revokes every session).
     */
    enableBearerRefresh(opts: {
        getRefreshToken: () => Promise<string | null> | string | null;
        onTokens: (tokens: {
            access_token: string;
            refresh_token: string;
        }) => Promise<void> | void;
        onSessionExpired?: () => void;
    }): void;
    /** Extra headers (e.g. CSRF token) merged into every mutating request. */
    setRequestHeaderProvider(provider: (() => Record<string, string>) | null): void;
    setAuthToken(token: string): void;
    getAuthToken(): string | null;
    clearAuthToken(): void;
    login(mobile: string, password: string): Promise<AuthResponse>;
    register(details: {
        mobile: string;
        password: string;
        role?: 'USER' | 'DRIVER' | 'BUSINESS';
        firstName?: string;
        lastName?: string;
    }): Promise<AuthResponse>;
    logout(refreshToken?: string): Promise<{
        message: string;
    }>;
    refreshToken(refreshToken: string): Promise<{
        access_token: string;
    }>;
    createShipment(payload: CreateShipmentInput): Promise<ApiShipment>;
    getVehicleCategories(): Promise<ApiVehicleCategory[]>;
    /** The caller's own shipments, newest first. */
    getMyShipments(): Promise<ApiCustomerShipment[]>;
    getMyShipment(shipmentId: string): Promise<ApiCustomerShipment>;
    /** Driver offers on the caller's shipment (owner only). */
    getShipmentOffers(shipmentId: string): Promise<ApiShipmentOffer[]>;
    /** Owner-only: the pickup/delivery codes the customer gives to the driver in person. */
    getHandoverCodes(shipmentId: string): Promise<ApiHandoverCodes>;
    requestQuote(shipmentId: string): Promise<ApiQuote>;
    confirmShipment(shipmentId: string): Promise<ApiShipment>;
    getSavedLocations(): Promise<ApiSavedLocation[]>;
    deleteSavedLocation(id: string): Promise<{
        deleted: boolean;
    }>;
    saveLocation(payload: {
        name: string;
        lat: number;
        lng: number;
        address?: string;
    }): Promise<any>;
    getDriverOffers(): Promise<ApiOffer[]>;
    /** Offers this driver can still act on (pending or countered, not expired). */
    getDriverOpenOffers(): Promise<ApiDriverOpenOffer[]>;
    /** The driver's assigned shipments: active ones plus the most recent finished ones. */
    getDriverJobs(): Promise<{
        active: ApiDriverJob[];
        recent: ApiDriverJob[];
    }>;
    getDriverDashboard(): Promise<{
        isOnline: boolean;
        verificationStatus: string | null;
    }>;
    /** The caller's submitted verification documents and their review status. */
    getMyVerificationDocuments(): Promise<ApiVerificationDocument[]>;
    /** Only approved drivers may go online; the server refuses otherwise. */
    setDriverOnline(isOnline: boolean): Promise<{
        isOnline: boolean;
    }>;
    /** `amount` is integer minor units. `proposedSchedule` is an ISO-8601 instant. */
    driverCounterOffer(offerId: string, amount: number, terms?: string, proposedSchedule?: string): Promise<unknown>;
    /** Resolves with the assigned shipment (never including handover codes). */
    driverAcceptOffer(offerId: string): Promise<{
        id: string;
        status: string;
    }>;
    /** Resolves with the assigned shipment; read the codes via getHandoverCodes. */
    userAcceptOffer(offerId: string): Promise<{
        id: string;
        status: string;
    }>;
    transitionBooking(bookingId: string, status: string, reason?: string): Promise<{
        id: string;
        status: string;
    }>;
    getBookingEvents(bookingId: string): Promise<any[]>;
    getLatestLocation(shipmentId: string): Promise<ApiTrackingLocation | null>;
    submitProofOfPickup(shipmentId: string, payload: {
        otpCode?: string;
        notes?: string;
        photos?: string[];
    }): Promise<any>;
    submitProofOfDelivery(shipmentId: string, payload: {
        otpCode: string;
        notes?: string;
        photos?: string[];
        signatureUrl?: string;
    }): Promise<any>;
    /** `amount` is optional and only compared against the server's own fare; it is never trusted. */
    createPaymentIntent(shipmentId: string, method: 'CASH' | 'ONLINE', amount?: number): Promise<any>;
    collectCash(shipmentId: string): Promise<any>;
    getLedgerBalance(): Promise<{
        balance: number;
    }>;
    parseBookingPrompt(prompt: string): Promise<ApiParsedBooking>;
    createCase(payload: {
        shipmentId?: string;
        type: 'DISPUTE' | 'LOST_CARGO' | 'DAMAGED_CARGO' | 'GENERAL';
        subject: string;
        description: string;
        evidenceUrl?: string;
    }): Promise<any>;
    getCases(): Promise<any[]>;
    createReview(payload: {
        shipmentId: string;
        revieweeId: string;
        rating: number;
        comment?: string;
    }): Promise<any>;
    getMe(): Promise<AuthUser>;
    listOrganizations(): Promise<ApiOrganization[]>;
    createOrganization(name: string, taxId?: string): Promise<any>;
    getOrganization(orgId: string): Promise<ApiOrganizationDetail>;
    addOrganizationMember(orgId: string, accountId: string, role?: string): Promise<any>;
    getBusinessDashboard(orgId: string): Promise<ApiDashboard>;
    uploadBusinessCsv(orgId: string, rows: ImportShipmentRow[]): Promise<ApiImportResult>;
    getBusinessImports(orgId: string): Promise<ApiImportBatch[]>;
    createRecurringTemplate(orgId: string, cronExpression: string, payloadTemplate: any): Promise<any>;
    getRecurringTemplates(orgId: string): Promise<ApiRecurringTemplate[]>;
    getBusinessShipments(orgId: string): Promise<ApiDashboardShipment[]>;
    getChatMessages(chatId: string): Promise<ApiChatMessage[]>;
    sendChatMessage(chatId: string, text: string): Promise<ApiChatMessage>;
}
export declare const createApiClient: (baseURL: string) => LoadifyApiClient;
//# sourceMappingURL=index.d.ts.map