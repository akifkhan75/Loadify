export type Language = 'en' | 'ar' | 'ur';
export type Gender = 'male' | 'female' | 'other';

export enum AppView {
    AUTH,
    SIGNUP,
    USER_HOME,
    USER_PROFILE,
    DRIVER_HOME
}

export enum BookingStatus {
    IDLE,
    INPUT, // User is inputting trip details
    SEARCHING, // Searching for available drivers
    SHOWING_DRIVERS, // A list of available drivers/offers is being shown
    CONFIRMING_BOOKING, // User has selected a driver/offer and is on the final confirmation screen
    DRIVER_CONFIRMED, // User has confirmed the booking
    EN_ROUTE_PICKUP, // Driver is on the way to the pickup location
    TRIP_IN_PROGRESS, // The trip is currently in progress
    COMPLETED, // The trip has been successfully completed
    ERROR, // An error occurred during the booking process
}

export enum ServiceLevel {
    MOVE_ONLY = 'move_only',
    MOVE_LOAD = 'move_load',
    MOVE_PACK_LOAD = 'move_pack_load',
}

export enum DocumentStatus {
    NOT_UPLOADED = 'doc_not_uploaded',
    PENDING = 'doc_pending',
    APPROVED = 'doc_approved',
    REJECTED = 'doc_rejected',
}

export interface Document {
    nameKey: string;
    status: DocumentStatus;
    file?: any;
}

export interface BookingSchedule {
    type: 'now' | 'scheduled';
    dateTime?: string;
}

export interface BookingDetails {
    vehicleId: string | null;
    distance: number;
}

export interface Account {
    id: string;
    mobile: string;
    name: string;
    password?: string;
    type: 'user' | 'driver';
}

export interface User extends Account {
    type: 'user';
    gender: Gender | null;
    country: string;
    city: string;
    address: string;
    addresses: {
        home?: string;
        work?: string;
    };
}

export interface UserBooking {
    id: string;
    date: string;
    pickup: string;
    dropoff: string;
    fare: number;
    driver: {
        name: string;
        vehicle: string;
    };
    status: 'Completed' | 'Cancelled';
}

// --- DRIVER-SPECIFIC TYPES ---
export type DriverTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface CustomerReview {
    customerName: string;
    rating: number; // 1-5
    comment: string;
    date: string;
}

export interface LoadingTeam {
    hasTeam: boolean;
    teamSize: number; // e.g., 2 persons
}

export interface VehicleProfile {
    pictures: string[]; // URLs to images
    sizeId: string; // Corresponds to a Vehicle ID like 'mini-truck'
    registrationNumber: string;
    color: string;
    make: string;
    model: string;
}

export interface DriverProfileData {
    gender: Gender | null;
    country: string;
    city: string;
    vehicleProfile: VehicleProfile;
    workingHours: string; // e.g., "Mon-Sat, 9 AM - 7 PM"
    addresses: {
        home: string;
        work: string;
    };
    documents: {
        cnic: Document;
        license: Document;
        vehicleDocs: Document;
    };
    loadingTeam: LoadingTeam;
}
// --- END DRIVER-SPECIFIC TYPES ---


export interface Driver extends Account {
    type: 'driver';
    photoUrl: string;
    rating: number;
    tier: DriverTier;
    reviews: CustomerReview[];
    profile: DriverProfileData;
}

export interface Vehicle {
  id: string;
  nameKey: string;
  descriptionKey: string;
  capacity: string;
  imageUrl: string;
  icon: { name: string; type: 'feather' | 'material' | 'ionicons' | 'ant'; };
  baseFare: number;
  perKmRate: number;
  seats: number;
}

export interface AvailableDriver {
    id: string; // driver's account id
    name: string;
    photoUrl: string;
    rating: number;
    vehicleName: string;
    licensePlate: string;
    distanceAway: number; // in km
    eta: number; // in mins
    fare: number; // The driver's bid for the ride
    chatId: string; // New field for chat
    loadingTeam: LoadingTeam; // new field for team info
    otpDelivery?: string;
    offer?: {
        newDateTime: string;
    }
}

export interface RideInfoFromAI {
    pickup: string;
    dropoff: string;
    vehicleType: 'mini-truck' | 'pickup' | 'large-truck' | 'Unknown';
}

export interface RideRequest {
    id: number;
    from: string;
    to: string;
    fare: number;
    vehicle: string;
    schedule: string;
    userId: string;
    userName: string;
    userMobile: string;
    chatId: string;
    distanceKm?: number;
    estimatedDuration?: string;
    cargoDescription?: string;
    weightKg?: number;
}

export interface ChatMessage {
    id: string;
    senderId: string;
    text: string;
    timestamp: number;
}

export interface AuthUser {
    id: string;
    mobile: string;
    role: 'USER' | 'DRIVER' | 'BUSINESS' | 'ADMIN';
    firstName?: string;
    lastName?: string;
}

export interface ApiOrganization {
    id: string;
    name: string;
    taxId?: string;
    role: 'OWNER' | 'ADMIN' | 'DISPATCHER' | 'MEMBER';
}

export interface ApiOrganizationMember {
    accountId: string;
    role: ApiOrganization['role'];
    account: { id: string; firstName: string | null; lastName: string | null; role: string };
}

export interface ApiOrganizationDetail {
    id: string;
    name: string;
    taxId: string | null;
    members: ApiOrganizationMember[];
}

export interface ApiImportBatch {
    id: string;
    orgId: string;
    uploadedBy: string;
    totalRows: number;
    successfulRows: number;
    failedRows: number;
    status: string;
    createdAt: string;
}

export interface ApiImportResult extends ApiImportBatch {
    /** First failed rows only (capped by the server); rowIndex is zero-based. */
    failures: { rowIndex: number; message: string }[];
}

/** One row of a bulk shipment import. Coordinates are required; the server re-validates everything. */
export interface ImportShipmentRow {
    pickupAddress?: string;
    dropoffAddress?: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    cargoWeightKg?: number;
    cargoDescription?: string;
}

export interface ApiRecurringTemplate {
    id: string;
    cronExpression: string;
    payloadTemplate: Record<string, unknown>;
    isActive: boolean;
    nextRunAt: string | null;
    createdAt: string;
}

export interface Money {
    amountMinor: number;
    currency: string;
}

export interface ApiCustomerShipment {
    id: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    pickupAddress: string | null;
    dropoffAddress: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
    pickupTime: string | null;
    driver: { accountId: string; name: string | null } | null;
    chatId: string | null;
    fare: Money | null;
    quote: (Money & { expiresAt: string }) | null;
    payment: { method: string; status: string } | null;
    cargo: { type: string; weightKg: number; description: string | null } | null;
}

export interface ApiShipmentOffer {
    id: string;
    status: string;
    createdAt: string;
    driverName: string | null;
    vehicle: { make: string; model: string; year: number; category: string | null } | null;
    terms: {
        amountMinor: number;
        currency: string;
        note: string | null;
        proposedBy: string;
        proposedSchedule: string | null;
        expiresAt: string;
        expired: boolean;
    } | null;
}

export interface ApiDriverJob {
    id: string;
    status: string;
    updatedAt: string;
    pickupAddress: string | null;
    dropoffAddress: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
    pickupTime: string | null;
    customerFirstName: string | null;
    chatId: string | null;
    fare: Money | null;
    payment: { method: string; status: string } | null;
    cargo: { type: string; weightKg: number; description: string | null } | null;
    pickupProofSubmitted: boolean;
    deliveryProofSubmitted: boolean;
}

export interface ApiDriverOpenOffer {
    id: string;
    status: string;
    createdAt: string;
    pickupAddress: string | null;
    dropoffAddress: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
    pickupTime: string | null;
    cargo: { type: string; weightKg: number } | null;
    terms: { amountMinor: number; currency: string; proposedBy: string; proposedSchedule: string | null; expiresAt: string } | null;
}

export interface ApiVerificationDocument {
    id: string;
    documentType: string;
    status: string;
    rejectionReason?: string | null;
    uploadedAt: string;
}

export interface ApiChatMessage {
    id: string;
    chatId: string;
    senderId: string;
    text: string;
    createdAt: string;
}

export interface CreateShipmentInput {
    pickupAddress?: string;
    dropoffAddress?: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    /** ISO-8601 instant (UTC). Omit for "now". */
    pickupTime?: string;
    cargo?: { weight: number; cargoType?: 'GENERAL' | 'FRAGILE' | 'HAZARDOUS' | 'TEMPERATURE_CONTROLLED'; description?: string };
    /** Preferred vehicle class from `getVehicleCategories()`. */
    vehicleCategoryId?: string;
}

export interface ApiSavedLocation {
    id: string;
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    createdAt: string;
}

export interface ApiVehicleCategory {
    id: string;
    name: string;
    minPayloadCapacity: number;
    maxPayloadCapacity: number;
}

/** What the AI parser may suggest. Untrusted: coordinates only pre-fill the form, the customer confirms. */
export interface ApiParsedBooking {
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    cargoType: string;
    serviceLevel: string;
}

export interface ApiHandoverCodes {
    /** Null once the pickup proof is submitted, outside the active window, or for legacy shipments. */
    pickupCode: string | null;
    deliveryCode: string | null;
}

export interface ApiDashboardShipment {
    id: string;
    status: string;
    pickupAddress: string | null;
    dropoffAddress: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
    pickupTime: string | null;
    updatedAt: string;
    driverName: string | null;
    fare: { amountMinor: number; currency: string } | null;
    cargo: { type: string; weightKg: number } | null;
}

export interface ApiDashboard {
    generatedAt: string;
    periodStartUtc: string;
    counts: { active: number; scheduled: number; deliveredLast30Days: number };
    nextScheduledPickup: string | null;
    spendThisMonth: { currency: string; amountMinor: number }[];
    activeShipments: ApiDashboardShipment[];
    recentShipments: ApiDashboardShipment[];
}

export interface AuthResponse {
    access_token: string;
    refresh_token: string;
    user: AuthUser;
}

export interface ApiQuote {
    amount: number;
    currency: string;
    distanceKm: number;
    estimatedMinutes: number;
    breakdown?: Record<string, any>;
}

export interface ApiShipment {
    id: string;
    userId: string;
    driverId?: string | null;
    status: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    scheduledPickupTime?: string;
    vehicleTypeId?: string;
    estimatedFare?: number;
    currency?: string;
    distanceKm?: number;
    cargo?: any;
    offers?: ApiOffer[];
    createdAt?: string;
    updatedAt?: string;
}

export interface ApiOffer {
    id: string;
    shipmentId: string;
    driverId: string;
    amount: number;
    currency: string;
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'COUNTERED';
    terms?: string;
    driver?: {
        id: string;
        accountId: string;
        account?: {
            firstName?: string;
            lastName?: string;
            mobile?: string;
        };
    };
    shipment?: ApiShipment;
    createdAt?: string;
}

export interface ApiTrackingLocation {
    id?: string;
    shipmentId: string;
    lat: number;
    lng: number;
    heading?: number;
    speed?: number;
    accuracy?: number;
    /** When the driver's device reported this position (ISO-8601). */
    timestamp?: string;
}
