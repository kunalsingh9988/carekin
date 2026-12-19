import type { NavigatorScreenParams } from "@react-navigation/native";
import type { ServiceSlug } from "../api/services";

export type AuthStackParamList = {
  SignIn: undefined;
};

// Family — each tab hosts its own stack so deep screens keep the tab bar.
export type FamilyServicesStackParamList = {
  Services: undefined;
  ServiceDetail: { slug: ServiceSlug };
  RequestService: { slug: ServiceSlug; recipientId?: string };
};

export type FamilyRequestsStackParamList = {
  Requests: undefined;
  RequestDetail: { id: string };
  RequestEdit: { id: string };
};

export type FamilyBookingsStackParamList = {
  Bookings: undefined;
  BookingDetail: { id: string };
  Chat: { bookingId: string };
};

export type FamilyTabParamList = {
  FindCare: NavigatorScreenParams<FamilyServicesStackParamList>;
  RequestsTab: NavigatorScreenParams<FamilyRequestsStackParamList>;
  BookingsTab: NavigatorScreenParams<FamilyBookingsStackParamList>;
  Account: undefined;
};

export type FamilyOnboardingStackParamList = {
  FamilyOnboarding: undefined;
};

// Provider
export type ProviderOffersStackParamList = {
  Offers: undefined;
  OfferDetail: { id: string };
};

export type ProviderJobsStackParamList = {
  Jobs: undefined;
  JobDetail: { id: string };
  Chat: { bookingId: string };
};

export type ProviderTabParamList = {
  OffersTab: undefined;
  JobsTab: undefined;
  Account: undefined;
};

export type ProviderOnboardingStackParamList = {
  ProviderOnboarding: undefined;
};
