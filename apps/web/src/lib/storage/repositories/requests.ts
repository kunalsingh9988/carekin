import { backendEnabled } from "@/lib/backend/config";
import { remote } from "@/lib/backend/browser";
import { isDevelopmentProviderId } from "@/lib/development-providers";
import { get, newId, set } from "../client";
import { HOURLY_RATE_PAISE, DEFAULT_COMMISSION_RATE } from "../../business";
import { getDemoSettings } from "../settings";
import type { AvailabilityDay } from "./workspace";
import { addNotification } from "./notifications";
import type {
  AssignedProvider,
  Booking,
  CareRecipient,
  CurrentUser,
  FamilyProfile,
  ParentalConsent,
  Provider,
  ProviderType,
  Review,
  ServiceOffer,
  ServiceQuote,
  ServiceRequest,
} from "../types";
import type { CoverageCheck } from "../types";

const REQUESTS_KEY = "serviceRequests";
const OFFERS_KEY = "serviceOffers";
// Provisional development values mirroring the server settings — the offer
// window is an owner decision for production; the respond delay simulates
// the caretaker acting on the notification inside demo mode.
export const OFFER_WINDOW_MS = 30 * 60 * 1000;
export const RESPOND_AFTER_MS = 15 * 1000;
export const MATCH_RADIUS_METERS = 10_000;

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

export interface UpdateServiceRequestInput {
  scheduledAt?: string;
  durationHours?: number;
  address?: string;
  latitude?: number;
  longitude?: number;
}

// ── Demo helpers (mirror carekin.* rules) ───────────────────────────────
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  const bounded = Math.min(1, Math.max(0, a));
  return R * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

// Asia/Kolkata local date/time — availability windows are evaluated in
// India time, same as carekin.assert_slot on the server.
function istParts(iso: string): { day: number; minutes: number; date: string } {
  const ist = new Date(new Date(iso).getTime() + 5.5 * 3600000);
  return { day: ist.getUTCDay(), minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(), date: ist.toISOString().slice(0, 10) };
}

function hhmm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

export function requestArea(address: string): string {
  const at = address.indexOf(",");
  return at > 0 ? address.slice(at + 1).trim() : address;
}

function validateSlot(scheduledAt: string, durationHours: number): string | null {
  const start = Date.parse(scheduledAt);
  if (!Number.isFinite(start) || start <= Date.now() || start > Date.now() + 180 * 86400000) return "Choose a future visit of 1–12 hours, within 180 days.";
  if (!(durationHours >= 1 && durationHours <= 12 && (durationHours * 2) % 1 === 0)) return "Choose a future visit of 1–12 hours, within 180 days.";
  if (istParts(scheduledAt).date !== istParts(new Date(start + durationHours * 3600000).toISOString()).date) return "The visit must fit inside a single day (India time).";
  return null;
}

// The eligibility rule shared by fan-out, demo resolution and re-checks —
// identical conditions to carekin.open_offers on the server.
export function eligibleDemoProviders(request: Pick<ServiceRequest, "service" | "latitude" | "longitude" | "scheduled_at" | "ends_at">): (Provider & { distance_km: number })[] {
  const providers = get<Provider[]>("providers", []);
  const availability = get<Record<string, AvailabilityDay[]>>("availability", {});
  const bookings = get<Booking[]>("bookings", []);
  const start = Date.parse(request.scheduled_at);
  const end = Date.parse(request.ends_at);
  const startIst = istParts(request.scheduled_at);
  const endIst = istParts(request.ends_at);
  return providers
    .filter((p) => !isDevelopmentProviderId(p.id))
    .filter((p) => p.verification_status === "approved" && p.type === request.service)
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && p.latitude >= -90 && p.latitude <= 90 && p.longitude >= -180 && p.longitude <= 180)
    .filter((p) => {
      if (startIst.date !== endIst.date) return false;
      const day = (availability[p.id] ?? []).find((d) => d.day === startIst.day);
      return !!day?.enabled && hhmm(day.start) <= startIst.minutes && hhmm(day.end) >= endIst.minutes;
    })
    .filter((p) => !bookings.some((b) => b.provider_id === p.id && ["requested", "confirmed", "in_progress"].includes(b.status) && Date.parse(b.scheduled_at) < end && Date.parse(b.scheduled_at) + b.duration_hours * 3600000 > start))
    .map((p) => ({ ...p, distance_km: haversineKm(p.latitude, p.longitude, request.latitude, request.longitude) }))
    .filter((p) => p.distance_km * 1000 <= MATCH_RADIUS_METERS)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, 50);
}

function demoNotifyProvider(providerId: string, type: Parameters<typeof addNotification>[1], message: string) {
  const provider = get<Provider[]>("providers", []).find((p) => p.id === providerId);
  if (provider?.user_id) void addNotification(provider.user_id, type, message);
}
function demoNotifyFamily(familyId: string, type: Parameters<typeof addNotification>[1], message: string) {
  const family = get<FamilyProfile[]>("families", []).find((f) => f.id === familyId);
  if (family?.user_id) void addNotification(family.user_id, type, message);
}

function offerView(offer: ServiceOffer): ServiceOffer {
  const request = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id);
  const recipient = get<CareRecipient[]>("careRecipients", []).find((r) => r.id === request?.care_recipient_id);
  if (!request) return offer;
  return {
    ...offer,
    service: request.service,
    area: requestArea(request.address),
    scheduled_at: request.scheduled_at,
    ends_at: request.ends_at,
    duration_hours: request.duration_hours,
    earnings_paise: request.amount_paise - request.commission_paise,
    recipient_name: recipient?.name.split(",")[0].trim().split(" ")[0] ?? "Care recipient",
    recipient_type: recipient?.type,
    expires_at: request.expires_at,
    booking_id: request.booking_id,
    request_status: request.status,
  };
}

function saveRequest(updated: ServiceRequest) {
  set(REQUESTS_KEY, get<ServiceRequest[]>(REQUESTS_KEY, []).map((r) => (r.id === updated.id ? updated : r)));
}

// Lazy resolution mirroring the server: an open request whose window has
// passed expires; in demo mode an eligible match simulates the caretaker
// accepting after the notification delay — exercising the same
// finding → confirmed / unavailable / expired transitions without a real
// second person.
function resolveDemoRequest(request: ServiceRequest): ServiceRequest {
  const nowMs = Date.now();
  if (request.status !== "open") return request;
  if (nowMs >= Date.parse(request.expires_at)) {
    const expired: ServiceRequest = { ...request, status: "expired", updated_at: new Date().toISOString() };
    saveRequest(expired);
    set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.request_id === request.id && o.status === "open" ? { ...o, status: "closed" } : o)));
    demoNotifyFamily(request.family_id, "match_update", "No caretaker responded in time — adjust the time or address and try again.");
    return expired;
  }
  if (nowMs - Date.parse(request.created_at) < RESPOND_AFTER_MS) return request;
  const openOfferProviders = new Set(
    get<ServiceOffer[]>(OFFERS_KEY, [])
      .filter((o) => o.request_id === request.id && o.status === "open")
      .map((o) => o.provider_id),
  );
  const eligible = eligibleDemoProviders(request).filter((p) => openOfferProviders.has(p.id));
  if (eligible.length === 0) {
    const unavailable: ServiceRequest = { ...request, status: "unavailable", updated_at: new Date().toISOString() };
    saveRequest(unavailable);
    demoNotifyFamily(request.family_id, "match_update", "No caretaker is available within 10 km for this service at your selected time. Try a different time or address.");
    return unavailable;
  }
  const winner = eligible[0];
  const nowIso = new Date().toISOString();
  const bookings = get<Booking[]>("bookings", []);
  const booking: Booking = {
    id: newId(),
    family_id: request.family_id,
    provider_id: winner.id,
    care_recipient_id: request.care_recipient_id,
    type: "one_off",
    status: "confirmed",
    scheduled_at: request.scheduled_at,
    duration_hours: request.duration_hours,
    amount_paise: request.amount_paise,
    commission_paise: request.commission_paise,
    subscription_id: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  set("bookings", [...bookings, booking]);
  const matched: ServiceRequest = { ...request, status: "matched", booking_id: booking.id, updated_at: nowIso };
  saveRequest(matched);
  set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.request_id === request.id && o.status === "open" ? { ...o, status: o.provider_id === winner.id ? "accepted" : "closed", responded_at: nowIso } : o)));
  demoNotifyFamily(request.family_id, "booking_confirmed", "A caretaker accepted your request — your booking is confirmed.");
  demoNotifyProvider(winner.id, "booking_confirmed", "You accepted the visit — it is confirmed.");
  return matched;
}

function openDemoOffers(request: ServiceRequest): number {
  const eligible = eligibleDemoProviders(request);
  const nowIso = new Date().toISOString();
  const offers: ServiceOffer[] = eligible.map((p) => ({ id: newId(), request_id: request.id, provider_id: p.id, status: "open", created_at: nowIso, responded_at: null }));
  set(OFFERS_KEY, [...get<ServiceOffer[]>(OFFERS_KEY, []), ...offers]);
  for (const p of eligible) demoNotifyProvider(p.id, "service_offer", "A care request near you is waiting for your response.");
  return offers.length;
}

// ── Demo implementations ────────────────────────────────────────────────
// Reads the same `settings` store the admin Settings page edits, mirroring
// the server's coverage_open_everywhere / coverage_areas_json rows.
async function demo_checkCoverage(latitude: number, longitude: number): Promise<CoverageCheck> {
  const settings = getDemoSettings();
  if (settings.coverage_open_everywhere === "true") return { available: true, area: null };
  let areas: { name: string; latitude: number; longitude: number; radius_km?: number }[] = [];
  try { areas = JSON.parse(settings.coverage_areas_json); } catch { areas = []; }
  let nearest: { name: string; km: number } | null = null;
  for (const area of areas) {
    const km = haversineKm(latitude, longitude, area.latitude, area.longitude);
    if (km <= (area.radius_km ?? 50) && (!nearest || km < nearest.km)) nearest = { name: area.name, km };
  }
  return nearest ? { available: true, area: nearest.name } : { available: false, area: null };
}

async function demo_getQuote(_service: ProviderType, durationHours: number): Promise<ServiceQuote> {
  if (!(durationHours >= 1 && durationHours <= 12 && (durationHours * 2) % 1 === 0)) throw new Error("Choose a visit of 1–12 hours.");
  const amount = Math.round(HOURLY_RATE_PAISE * durationHours);
  return { duration_hours: durationHours, amount_paise: amount, commission_paise: Math.round(amount * DEFAULT_COMMISSION_RATE), hourly_rate_paise: HOURLY_RATE_PAISE, development: true };
}

async function demo_createServiceRequest(input: CreateServiceRequestInput): Promise<ServiceRequest> {
  const families = get<FamilyProfile[]>("families", []);
  const family = families.find((f) => f.id === input.familyId);
  if (!family) throw new Error("Family unavailable.");
  if (input.service !== "caregiver" && input.service !== "babysitter") throw new Error("Choose a service.");
  const recipient = get<CareRecipient[]>("careRecipients", []).find((r) => r.id === input.careRecipientId);
  if (!recipient || recipient.family_id !== family.id || !((recipient.type === "elder" && input.service === "caregiver") || (recipient.type === "child" && input.service === "babysitter"))) throw new Error("Choose a matching care recipient.");
  if (recipient.type === "child" && !get<ParentalConsent[]>("parentalConsents", []).some((c) => c.id === recipient.parental_consent_id && c.care_recipient_id === recipient.id && !c.withdrawn_at)) throw new Error("Guardian consent is required.");
  if (!input.address.trim() || input.address.trim().length > 1000) throw new Error("Confirm the visit address.");
  if (!(input.latitude >= -90 && input.latitude <= 90 && input.longitude >= -180 && input.longitude <= 180)) throw new Error("We could not pin this address on the map. Fix the address and try again.");
  const slotError = validateSlot(input.scheduledAt, input.durationHours);
  if (slotError) throw new Error(slotError);
  const requestKey = input.requestKey || `${input.careRecipientId}:${input.scheduledAt}:${input.durationHours}`;
  const existing = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.family_id === family.id && r.request_key === requestKey);
  if (existing) return resolveDemoRequest(existing);
  const openCount = get<ServiceRequest[]>(REQUESTS_KEY, []).filter((r) => r.family_id === family.id && Date.parse(r.created_at) > Date.now() - 3600000);
  if (openCount.length >= 5 || get<ServiceRequest[]>(REQUESTS_KEY, []).filter((r) => r.family_id === family.id && r.status === "open").length >= 10) throw new Error("Too many outstanding requests. Review your existing requests before creating another.");
  const nowIso = new Date().toISOString();
  const amount = Math.round(HOURLY_RATE_PAISE * input.durationHours);
  const request: ServiceRequest = {
    id: newId(),
    family_id: family.id,
    care_recipient_id: recipient.id,
    service: input.service,
    address: input.address.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    scheduled_at: input.scheduledAt,
    ends_at: new Date(Date.parse(input.scheduledAt) + input.durationHours * 3600000).toISOString(),
    duration_hours: input.durationHours,
    amount_paise: amount,
    commission_paise: Math.round(amount * DEFAULT_COMMISSION_RATE),
    status: "open",
    expires_at: new Date(Date.now() + OFFER_WINDOW_MS).toISOString(),
    booking_id: null,
    request_key: requestKey,
    created_at: nowIso,
    updated_at: nowIso,
  };
  const count = openDemoOffers(request);
  if (count === 0) request.status = "unavailable";
  set(REQUESTS_KEY, [...get<ServiceRequest[]>(REQUESTS_KEY, []), request]);
  return { ...request, open_offers: count };
}

async function demo_listServiceRequestsForFamily(familyId: string): Promise<ServiceRequest[]> {
  const all = get<ServiceRequest[]>(REQUESTS_KEY, []).filter((r) => r.family_id === familyId);
  return all.map((r) => { const resolved = resolveDemoRequest(r); return { ...resolved, open_offers: get<ServiceOffer[]>(OFFERS_KEY, []).filter((o) => o.request_id === r.id && o.status === "open").length }; }).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function demo_getServiceRequest(requestId: string): Promise<ServiceRequest | null> {
  const request = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === requestId);
  if (!request) return null;
  const resolved = resolveDemoRequest(request);
  return { ...resolved, open_offers: get<ServiceOffer[]>(OFFERS_KEY, []).filter((o) => o.request_id === requestId && o.status === "open").length };
}

async function demo_withdrawServiceRequest(requestId: string): Promise<ServiceRequest> {
  const request = await demo_getServiceRequest(requestId);
  if (!request) throw new Error("Request unavailable.");
  if (!["open", "unavailable", "expired"].includes(request.status)) throw new Error("This request can no longer be withdrawn.");
  const updated: ServiceRequest = { ...request, status: "withdrawn", updated_at: new Date().toISOString() };
  saveRequest(updated);
  set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.request_id === requestId && o.status === "open" ? { ...o, status: "closed" } : o)));
  return { ...updated, open_offers: 0 };
}

async function demo_updateServiceRequest(requestId: string, patch: UpdateServiceRequestInput): Promise<ServiceRequest> {
  const request = await demo_getServiceRequest(requestId);
  if (!request) throw new Error("Request unavailable.");
  const nowIso = new Date().toISOString();
  if (request.status === "matched") {
    if (!patch.address?.trim() || !(patch.latitude! >= -90 && patch.latitude! <= 90 && patch.longitude! >= -180 && patch.longitude! <= 180)) throw new Error("We could not pin this address on the map. Fix the address and try again.");
    const booking = get<Booking[]>("bookings", []).find((b) => b.id === request.booking_id);
    const provider = get<Provider[]>("providers", []).find((p) => p.id === booking?.provider_id);
    if (!provider || haversineKm(provider.latitude, provider.longitude, patch.latitude!, patch.longitude!) * 1000 > MATCH_RADIUS_METERS) throw new Error("The assigned caretaker is outside the 10 km service area for the new address.");
    const updated = { ...request, address: patch.address.trim(), latitude: patch.latitude!, longitude: patch.longitude!, updated_at: nowIso };
    saveRequest(updated);
    return updated;
  }
  if (!["open", "unavailable", "expired"].includes(request.status)) throw new Error("This request can no longer be changed.");
  const scheduledAt = patch.scheduledAt ?? request.scheduled_at;
  const durationHours = patch.durationHours ?? request.duration_hours;
  const address = patch.address?.trim() || request.address;
  const latitude = patch.latitude ?? request.latitude;
  const longitude = patch.longitude ?? request.longitude;
  const slotError = validateSlot(scheduledAt, durationHours);
  if (slotError) throw new Error(slotError);
  if (!(latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180)) throw new Error("We could not pin this address on the map. Fix the address and try again.");
  const amount = Math.round(HOURLY_RATE_PAISE * durationHours);
  const updated: ServiceRequest = { ...request, scheduled_at: scheduledAt, ends_at: new Date(Date.parse(scheduledAt) + durationHours * 3600000).toISOString(), duration_hours: durationHours, address, latitude, longitude, amount_paise: amount, commission_paise: Math.round(amount * DEFAULT_COMMISSION_RATE), status: "open", expires_at: new Date(Date.now() + OFFER_WINDOW_MS).toISOString(), updated_at: nowIso };
  saveRequest(updated);
  set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.request_id === requestId && o.status === "open" ? { ...o, status: "closed" } : o)));
  const count = openDemoOffers(updated);
  if (count === 0) { const unavailable = { ...updated, status: "unavailable" as const }; saveRequest(unavailable); return { ...unavailable, open_offers: 0 }; }
  return { ...updated, open_offers: count };
}

async function demo_listOffersForProvider(providerId: string): Promise<ServiceOffer[]> {
  const requests = get<ServiceRequest[]>(REQUESTS_KEY, []);
  for (const r of requests) resolveDemoRequest(r);
  return get<ServiceOffer[]>(OFFERS_KEY, [])
    .filter((o) => o.provider_id === providerId && o.status === "open")
    .filter((o) => get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === o.request_id)?.status === "open")
    .map(offerView)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function demo_getOfferForProvider(providerId: string, offerId: string): Promise<ServiceOffer> {
  const offer = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId && o.provider_id === providerId);
  if (!offer) throw new Error("Offer unavailable.");
  const request = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id);
  if (request) resolveDemoRequest(request);
  const fresh = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId);
  if (!fresh) throw new Error("This offer has closed.");
  return offerView(fresh);
}

async function demo_acceptOffer(providerId: string, offerId: string): Promise<Booking> {
  const offer = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId && o.provider_id === providerId);
  if (!offer) throw new Error("Offer unavailable.");
  const request = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id);
  if (!request) throw new Error("Offer unavailable.");
  resolveDemoRequest(request);
  const resolved = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id)!;
  const freshOffer = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId)!;
  if (resolved.status !== "open" || freshOffer.status !== "open") throw new Error("This offer has closed.");
  const provider = get<Provider[]>("providers", []).find((p) => p.id === providerId);
  if (!provider || provider.verification_status !== "approved") throw new Error("Provider approval required.");
  const still = eligibleDemoProviders(resolved);
  if (!still.some((p) => p.id === providerId)) throw new Error("This offer has closed.");
  const nowIso = new Date().toISOString();
  const booking: Booking = {
    id: newId(),
    family_id: resolved.family_id,
    provider_id: providerId,
    care_recipient_id: resolved.care_recipient_id,
    type: "one_off",
    status: "confirmed",
    scheduled_at: resolved.scheduled_at,
    duration_hours: resolved.duration_hours,
    amount_paise: resolved.amount_paise,
    commission_paise: resolved.commission_paise,
    subscription_id: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  set("bookings", [...get<Booking[]>("bookings", []), booking]);
  saveRequest({ ...resolved, status: "matched", booking_id: booking.id, updated_at: nowIso });
  set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.request_id === resolved.id && o.status === "open" ? { ...o, status: o.id === offerId ? "accepted" : "closed", responded_at: nowIso } : o)));
  demoNotifyFamily(resolved.family_id, "booking_confirmed", "A caretaker accepted your request — your booking is confirmed.");
  demoNotifyProvider(providerId, "booking_confirmed", "You accepted the visit — it is confirmed.");
  return booking;
}

async function demo_declineOffer(providerId: string, offerId: string): Promise<ServiceOffer> {
  const offer = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId && o.provider_id === providerId);
  if (!offer) throw new Error("Offer unavailable.");
  const request = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id);
  if (request) resolveDemoRequest(request);
  const resolved = get<ServiceRequest[]>(REQUESTS_KEY, []).find((r) => r.id === offer.request_id);
  const freshOffer = get<ServiceOffer[]>(OFFERS_KEY, []).find((o) => o.id === offerId)!;
  if (resolved?.status !== "open" || freshOffer.status !== "open") throw new Error("This offer has closed.");
  const nowIso = new Date().toISOString();
  const declined: ServiceOffer = { ...freshOffer, status: "declined", responded_at: nowIso };
  set(OFFERS_KEY, get<ServiceOffer[]>(OFFERS_KEY, []).map((o) => (o.id === offerId ? declined : o)));
  if (!get<ServiceOffer[]>(OFFERS_KEY, []).some((o) => o.request_id === resolved!.id && o.status === "open")) {
    saveRequest({ ...resolved!, status: "unavailable", updated_at: nowIso });
    demoNotifyFamily(resolved!.family_id, "match_update", "No caretaker is available within 10 km for this service at your selected time. Try a different time or address.");
  }
  return declined;
}

// Family-facing assigned caretaker — only after a real acceptance commits.
async function demo_getAssignedProvider(user: CurrentUser, bookingId: string): Promise<AssignedProvider | null> {
  const booking = get<Booking[]>("bookings", []).find((b) => b.id === bookingId);
  if (!booking) throw new Error("Booking unavailable.");
  const family = get<FamilyProfile[]>("families", []).find((f) => f.id === booking.family_id);
  const provider = get<Provider[]>("providers", []).find((p) => p.id === booking.provider_id);
  const allowed = (user.role === "family" && family?.user_id === user.id) || (user.role === "provider" && provider?.user_id === user.id) || user.role === "admin";
  if (!allowed) throw new Error("Booking unavailable.");
  if (!["confirmed", "in_progress", "completed", "disputed"].includes(booking.status)) throw new Error("A caretaker is assigned once a request is accepted.");
  if (!provider) return null;
  const reviews = get<Review[]>("reviews", []).filter((r) => r.provider_id === provider.id);
  return { name: provider.name, type: provider.type, bio: provider.bio, service_radius_km: provider.service_radius_km, verified: provider.verification_status === "approved", rating: { avg: reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0, count: reviews.length } };
}

// ── Backend adapters ────────────────────────────────────────────────────
export const getQuote: typeof demo_getQuote = (...args) => backendEnabled ? remote("services.getQuote", [{ service: args[0], durationHours: args[1] }]) : demo_getQuote(...args);
export const checkCoverage: typeof demo_checkCoverage = async (...args) => {
  if (!backendEnabled) return demo_checkCoverage(...args);
  try {
    return await remote("services.checkCoverage", [{ latitude: args[0], longitude: args[1] }]);
  } catch (e) {
    // If release 010 isn't applied (missing op) or the gateway is
    // unreachable, the shipped coverage_open_everywhere='true' default
    // means the open phase — answer available rather than hiding the check.
    if (e instanceof Error && /not enabled|does not exist|could not find|failed to fetch|load failed|networkerror|fetch/i.test(e.message)) {
      return { available: true, area: null };
    }
    throw e;
  }
};
export const createServiceRequest: typeof demo_createServiceRequest = (...args) => backendEnabled ? remote("requests.create", args) : demo_createServiceRequest(...args);
export const listServiceRequestsForFamily: typeof demo_listServiceRequestsForFamily = (...args) => backendEnabled ? remote("requests.listForFamily", args) : demo_listServiceRequestsForFamily(...args);
export const getServiceRequest: typeof demo_getServiceRequest = (...args) => backendEnabled ? remote("requests.getForFamily", args) : demo_getServiceRequest(...args);
export const withdrawServiceRequest: typeof demo_withdrawServiceRequest = (...args) => backendEnabled ? remote("requests.withdraw", args) : demo_withdrawServiceRequest(...args);
export const updateServiceRequest: typeof demo_updateServiceRequest = (...args) => backendEnabled ? remote("requests.update", args) : demo_updateServiceRequest(...args);
export const listOffersForProvider: typeof demo_listOffersForProvider = (...args) => backendEnabled ? remote("offers.listForProvider", args) : demo_listOffersForProvider(...args);
export const getOfferForProvider: typeof demo_getOfferForProvider = (...args) => backendEnabled ? remote("offers.getForProvider", [args[1]]) : demo_getOfferForProvider(...args);
export const acceptOffer: typeof demo_acceptOffer = (...args) => backendEnabled ? remote("offers.accept", [args[1]]) : demo_acceptOffer(...args);
export const declineOffer: typeof demo_declineOffer = (...args) => backendEnabled ? remote("offers.decline", [args[1]]) : demo_declineOffer(...args);
export const getAssignedProvider: typeof demo_getAssignedProvider = (...args) => backendEnabled ? remote("bookings.getAssignedProvider", [args[1]]) : demo_getAssignedProvider(...args);
