// Typed wrappers over the carekin_api gateway. Arg shapes mirror the web
// adapters in apps/web/src/lib/storage/repositories — the server validates
// identity from the JWT, never from args.
import { remote } from "./session";
import type {
  AssignedProvider,
  Booking,
  CareRecipient,
  CurrentUser,
  FamilyProfile,
  Message,
  ParentalConsentMethod,
  Provider,
  ProviderType,
  ServiceOffer,
  CoverageCheck,
  ServiceQuote,
  ServiceRequest,
  UserRole,
} from "./types";

// ── Auth & accounts ───────────────────────────────────────────────────────
export const authMe = () => remote<CurrentUser | null>("auth.me");
export const enroll = (role: UserRole) => remote<CurrentUser>("auth.enroll", [role]);
export const switchRole = (role: "family" | "provider") => remote<CurrentUser>("auth.switchRole", [role]);

// ── Family profile & recipients ───────────────────────────────────────────
export const getFamilyProfile = (userId: string) => remote<FamilyProfile | null>("families.getFamilyProfile", [userId]);
export const saveFamilyProfile = (userId: string, input: { name: string; address: string; latitude: number; longitude: number }) =>
  remote<FamilyProfile>("families.saveFamilyProfile", [userId, input]);
export const getCareRecipients = (familyId: string) => remote<CareRecipient[]>("families.getCareRecipients", [familyId]);
export const addElderRecipient = (familyId: string, input: { name: string; notes?: string }) =>
  remote<CareRecipient>("families.addElderRecipient", [familyId, input]);
export const addChildRecipientWithConsent = (
  familyId: string,
  input: { name: string; notes?: string },
  consent: { consentedBy: string; method: ParentalConsentMethod; consentedByName: string },
) => remote<CareRecipient>("families.addChildRecipientWithConsent", [familyId, input, consent]);

// ── Provider profile ──────────────────────────────────────────────────────
export const getMyProvider = (userId: string) => remote<Provider | null>("providers.getMyProvider", [userId]);
export const createProviderProfile = (
  userId: string,
  input: { type: ProviderType; name: string; phone: string; bio?: string; serviceRadiusKm: number; latitude: number; longitude: number },
) => remote<Provider>("providers.createProviderProfile", [userId, input]);

// ── Service requests & matching ───────────────────────────────────────────
export const getQuote = (service: ProviderType, durationHours: number) =>
  remote<ServiceQuote>("services.getQuote", [{ service, durationHours }]);
export const checkCoverage = async (latitude: number, longitude: number): Promise<CoverageCheck> => {
  try {
    return await remote<CoverageCheck>("services.checkCoverage", [{ latitude, longitude }]);
  } catch (e) {
    // Missing op (release 010 not applied) or unreachable gateway: shipped
    // coverage_open_everywhere='true' means open phase — answer available.
    if (e instanceof Error && /not enabled|does not exist|could not find|failed to fetch|network request failed/i.test(e.message)) {
      return { available: true, area: null };
    }
    throw e;
  }
};

export interface CreateServiceRequestInput {
  familyId: string;
  careRecipientId: string;
  service: ProviderType;
  address: string;
  latitude: number;
  longitude: number;
  scheduledAt: string;
  durationHours: number;
  requestKey?: string;
}
export const createServiceRequest = (input: CreateServiceRequestInput) =>
  remote<ServiceRequest>("requests.create", [input]);

export interface UpdateServiceRequestInput {
  scheduledAt?: string;
  durationHours?: number;
  address?: string;
  latitude?: number;
  longitude?: number;
}
export const listServiceRequestsForFamily = (familyId: string) =>
  remote<ServiceRequest[]>("requests.listForFamily", [familyId]);
export const getServiceRequest = (requestId: string) =>
  remote<ServiceRequest | null>("requests.getForFamily", [requestId]);
export const withdrawServiceRequest = (requestId: string) =>
  remote<ServiceRequest>("requests.withdraw", [requestId]);
export const updateServiceRequest = (requestId: string, patch: UpdateServiceRequestInput) =>
  remote<ServiceRequest>("requests.update", [requestId, patch]);

// ── Provider offers ───────────────────────────────────────────────────────
export const listOffersForProvider = (providerId: string) =>
  remote<ServiceOffer[]>("offers.listForProvider", [providerId]);
export const getOfferForProvider = (offerId: string) =>
  remote<ServiceOffer>("offers.getForProvider", [offerId]);
export const acceptOffer = (offerId: string) => remote<Booking>("offers.accept", [offerId]);
export const declineOffer = (offerId: string) => remote<ServiceOffer>("offers.decline", [offerId]);

// ── Bookings ──────────────────────────────────────────────────────────────
export const listBookingsForFamily = (familyId: string) =>
  remote<Booking[]>("bookings.listBookingsForFamily", [familyId]);
export const listBookingsForProvider = (providerId: string) =>
  remote<Booking[]>("bookings.listBookingsForProvider", [providerId]);
export const getBooking = (id: string) => remote<Booking | null>("bookings.getBooking", [id]);
export const getAssignedProvider = (bookingId: string) =>
  remote<AssignedProvider | null>("bookings.getAssignedProvider", [bookingId]);

// Provider actions — arg order mirrors the web adapter: [user, bookingId, action].
export const performBookingAction = (user: CurrentUser, bookingId: string, action: "accept" | "decline" | "cancel") =>
  remote<Booking>("workspace.performBookingAction", [user, bookingId, action]);
export const rescheduleBooking = (userId: string, bookingId: string, scheduledAt: string) =>
  remote<Booking>("workspace.rescheduleBooking", [userId, bookingId, scheduledAt]);

// ── Messages ──────────────────────────────────────────────────────────────
export const listMessages = (bookingId: string) => remote<Message[]>("messages.listMessages", [bookingId]);
export const sendMessage = (bookingId: string, senderId: string, senderRole: UserRole, content: string) =>
  remote<Message>("messages.sendMessage", [bookingId, senderId, senderRole, content]);
