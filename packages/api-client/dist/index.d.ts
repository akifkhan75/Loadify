import { BookingSchedule, AvailableDriver, RideInfoFromAI, Language, ChatMessage, ServiceLevel, RideRequest, AuthResponse, AuthUser, ApiShipment, ApiQuote, ApiOffer, ApiTrackingLocation, ApiOrganization, ApiDashboard, ApiHandoverCodes, ApiOrganizationDetail, ApiRecurringTemplate, ApiImportBatch, ApiImportResult, ImportShipmentRow } from '@loadify/types';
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
    createShipment(payload: {
        pickupAddress: string;
        dropoffAddress: string;
        pickupLat: number;
        pickupLng: number;
        dropoffLat: number;
        dropoffLng: number;
        scheduledPickupTime?: string;
        vehicleTypeId?: string;
        cargo?: any;
    }): Promise<ApiShipment>;
    /** Owner-only: the pickup/delivery codes the customer gives to the driver in person. */
    getHandoverCodes(shipmentId: string): Promise<ApiHandoverCodes>;
    requestQuote(shipmentId: string): Promise<ApiQuote>;
    confirmShipment(shipmentId: string): Promise<ApiShipment>;
    saveLocation(payload: {
        address: string;
        lat: number;
        lng: number;
        label?: string;
    }): Promise<any>;
    getDriverOffers(): Promise<ApiOffer[]>;
    driverCounterOffer(offerId: string, amount: number, terms?: string): Promise<{
        message: string;
        counterOffer: any;
    }>;
    driverAcceptOffer(offerId: string): Promise<{
        message: string;
        offer: any;
    }>;
    userAcceptOffer(offerId: string): Promise<{
        message: string;
        booking: any;
    }>;
    transitionBooking(bookingId: string, status: string, reason?: string): Promise<{
        message: string;
        status: string;
    }>;
    getBookingEvents(bookingId: string): Promise<any[]>;
    getLatestLocation(shipmentId: string): Promise<ApiTrackingLocation | null>;
    submitProofOfPickup(shipmentId: string, payload: {
        otpCode?: string;
        notes?: string;
    }): Promise<any>;
    submitProofOfDelivery(shipmentId: string, payload: {
        otpCode: string;
        receiverName?: string;
        signatureUrl?: string;
    }): Promise<any>;
    createPaymentIntent(shipmentId: string, method: 'CASH' | 'ONLINE' | 'WALLET', amount: number): Promise<any>;
    collectCash(shipmentId: string): Promise<any>;
    getLedgerBalance(): Promise<{
        balance: number;
    }>;
    parseBookingPrompt(prompt: string): Promise<any>;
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
    getBusinessShipments(orgId: string): Promise<any[]>;
    parseRideRequestWithAI(prompt: string, language?: Language): Promise<RideInfoFromAI>;
    findDrivers(vehicleId: string, schedule: BookingSchedule, serviceLevel: ServiceLevel, userId: string): Promise<AvailableDriver[]>;
    confirmBooking(offer: AvailableDriver): Promise<{
        bookingId: string;
        driver: AvailableDriver & {
            mobile: string;
        };
    }>;
    getDriverDashboard(driverId: string): Promise<{
        isOnline: boolean;
        requests: RideRequest[];
    }>;
    respondToRideRequest(requestId: number, response: 'accepted' | 'rejected' | 'offer_sent', newTime?: string): Promise<{
        success: boolean;
    }>;
    getChatHistory(chatId: string): Promise<ChatMessage[]>;
    sendMessage(chatId: string, senderId: string, text: string): Promise<ChatMessage>;
}
export declare const createApiClient: (baseURL: string) => LoadifyApiClient;
//# sourceMappingURL=index.d.ts.map