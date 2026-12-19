// Domain types mirrored from apps/web/src/lib/storage/types.ts — the
// gateway returns these lowercase snake_case shapes. The frozen
// @carekin/shared-types package describes the archived Prisma schema and
// intentionally is NOT used here.
export type UserRole = "family" | "provider" | "admin";
export type ProviderType = "caregiver" | "babysitter";
export type CareRecipientType = "elder" | "child";
export type VerificationStatus = "pending" | "approved" | "rejected";
export type BookingStatus = "requested" | "confirmed" | "in_progress" | "completed" | "cancelled" | "disputed";
export type ServiceRequestStatus = "open" | "matched" | "unavailable" | "expired" | "withdrawn";
export type ServiceOfferStatus = "open" | "accepted" | "declined" | "closed";
export type ParentalConsentMethod = "in_app_checkbox" | "digital_signature" | "otp_confirmation";

export interface CurrentUser {
  id: string;
  role: UserRole;
  phone: string;
  email?: string | null;
  display_name?: string | null;
  created_at: string;
}

export interface FamilyProfile {
  id: string;
  user_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  created_at: string;
  updated_at: string;
}

export interface Provider {
  id: string;
  user_id: string;
  type: ProviderType;
  name: string;
  phone: string;
  bio: string | null;
  service_radius_km: number;
  latitude: number;
  longitude: number;
  verification_status: VerificationStatus;
  photo_seed: string;
  created_at: string;
  updated_at: string;
}

export interface CareRecipient {
  id: string;
  family_id: string;
  type: CareRecipientType;
  name: string;
  notes: string | null;
  parental_consent_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  family_id: string;
  provider_id: string | null;
  care_recipient_id: string;
  type: "one_off" | "subscription";
  status: BookingStatus;
  scheduled_at: string;
  duration_hours: number;
  amount_paise: number;
  commission_paise: number;
  pending_scheduled_at?: string | null;
  subscription_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceRequest {
  id: string;
  family_id: string;
  care_recipient_id: string;
  service: ProviderType;
  address: string;
  latitude: number;
  longitude: number;
  scheduled_at: string;
  ends_at: string;
  duration_hours: number;
  amount_paise: number;
  commission_paise: number;
  status: ServiceRequestStatus;
  expires_at: string;
  booking_id: string | null;
  request_key: string;
  created_at: string;
  updated_at: string;
  open_offers?: number;
}

export interface ServiceOffer {
  id: string;
  request_id: string;
  provider_id: string;
  status: ServiceOfferStatus;
  created_at: string;
  responded_at: string | null;
  service?: ProviderType;
  area?: string;
  scheduled_at?: string;
  ends_at?: string;
  duration_hours?: number;
  earnings_paise?: number;
  recipient_name?: string;
  recipient_type?: CareRecipientType;
  expires_at?: string;
}

export interface ServiceQuote {
  duration_hours: number;
  amount_paise: number;
  commission_paise: number;
  hourly_rate_paise: number;
  development: boolean;
}

export interface CoverageCheck {
  available: boolean;
  area: string | null;
}

export interface AssignedProvider {
  name: string;
  type: ProviderType;
  bio: string | null;
  service_radius_km: number;
  verified: boolean;
  rating: { avg: number; count: number };
}

export interface Message {
  id: string;
  booking_id: string;
  sender_id: string;
  sender_role: UserRole;
  content: string;
  created_at: string;
}
