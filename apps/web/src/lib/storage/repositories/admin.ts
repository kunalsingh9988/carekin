import { backendEnabled } from "@/lib/backend/config";
import { remote } from "@/lib/backend/browser";
import { get, newId, set } from "../client";
import { requestArea } from "./requests";
import { getDemoSettings, EDITABLE_SETTINGS } from "../settings";
import type { AdminServiceRequest, Dispute, PlatformSetting, Provider, ServiceOffer, ServiceRequest, VerificationReview } from "../types";

const PROVIDERS_KEY = "providers";
const REVIEWS_KEY = "verificationReviews";
const DISPUTES_KEY = "disputes";
const REQUESTS_KEY = "serviceRequests";
const OFFERS_KEY = "serviceOffers";
const FAMILIES_KEY = "families";

 async function demo_listPendingVerifications(): Promise<Provider[]> {
  const all = get<Provider[]>(PROVIDERS_KEY, []);
  return all.filter((p) => p.verification_status === "pending").sort((a, b) => a.created_at.localeCompare(b.created_at));
}

async function reviewProvider(
  id: string,
  toStatus: "approved" | "rejected",
  reason: string | null,
  reviewedBy: string,
): Promise<Provider> {
  const all = get<Provider[]>(PROVIDERS_KEY, []);
  const existing = all.find((p) => p.id === id);
  if (!existing) throw new Error(`Provider ${id} not found`);
  if (existing.verification_status !== "pending") {
    throw new Error(`Provider ${id} is already ${existing.verification_status}, not pending`);
  }

  const updated: Provider = { ...existing, verification_status: toStatus, updated_at: new Date().toISOString() };
  set(
    PROVIDERS_KEY,
    all.map((p) => (p.id === id ? updated : p)),
  );

  const reviews = get<VerificationReview[]>(REVIEWS_KEY, []);
  const review: VerificationReview = {
    id: newId(),
    provider_id: id,
    from_status: "pending",
    to_status: toStatus,
    reviewed_by: reviewedBy,
    reason,
    created_at: new Date().toISOString(),
  };
  set(REVIEWS_KEY, [...reviews, review]);

  return updated;
}

// Same "only PENDING can transition, human admin always decides" rule as
// the real backend's review_verification() RPC — replicated as a business
// rule here since there's no RLS/security-definer function to enforce it
// (Guardrails, Section 2/5).
 async function demo_approveProvider(id: string, reviewedBy: string): Promise<Provider> {
  return reviewProvider(id, "approved", null, reviewedBy);
}

 async function demo_rejectProvider(id: string, reason: string, reviewedBy: string): Promise<Provider> {
  return reviewProvider(id, "rejected", reason, reviewedBy);
}

 async function demo_listDisputes(): Promise<Dispute[]> {
  return get<Dispute[]>(DISPUTES_KEY, []).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

 async function demo_raiseDispute(bookingId: string, raisedBy: string, reason: string): Promise<Dispute> {
  const all = get<Dispute[]>(DISPUTES_KEY, []);
  const created: Dispute = {
    id: newId(),
    booking_id: bookingId,
    raised_by: raisedBy,
    reason,
    status: "open",
    resolution_notes: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  set(DISPUTES_KEY, [...all, created]);
  return created;
}

 async function demo_resolveDispute(id: string, resolutionNotes: string): Promise<Dispute> {
  const all = get<Dispute[]>(DISPUTES_KEY, []);
  const existing = all.find((d) => d.id === id);
  if (!existing) throw new Error(`Dispute ${id} not found`);
  const updated: Dispute = {
    ...existing,
    status: "resolved",
    resolution_notes: resolutionNotes,
    resolved_at: new Date().toISOString(),
  };
  set(
    DISPUTES_KEY,
    all.map((d) => (d.id === id ? updated : d)),
  );
  return updated;
}

// ── Funnel + platform settings ──────────────────────────────────────────
async function demo_listServiceRequests(): Promise<AdminServiceRequest[]> {
  const requests = get<ServiceRequest[]>(REQUESTS_KEY, []);
  const offers = get<ServiceOffer[]>(OFFERS_KEY, []);
  const families = get<{ id: string; name: string }[]>(FAMILIES_KEY, []);
  return requests
    .map((r) => {
      const mine = offers.filter((o) => o.request_id === r.id);
      return {
        id: r.id,
        service: r.service,
        status: r.status,
        area: requestArea(r.address),
        family_name: families.find((f) => f.id === r.family_id)?.name ?? "Family",
        scheduled_at: r.scheduled_at,
        duration_hours: r.duration_hours,
        amount_paise: r.amount_paise,
        booking_id: r.booking_id ?? null,
        expires_at: r.expires_at,
        created_at: r.created_at,
        offers_open: mine.filter((o) => o.status === "open").length,
        offers_accepted: mine.filter((o) => o.status === "accepted").length,
        offers_declined: mine.filter((o) => o.status === "declined").length,
        offers_closed: mine.filter((o) => o.status === "closed").length,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function demo_listSettings(): Promise<PlatformSetting[]> {
  return Object.entries(getDemoSettings()).map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key));
}

async function demo_updateSetting(key: string, value: string): Promise<PlatformSetting> {
  const rule = EDITABLE_SETTINGS.find((s) => s.key === key);
  if (!rule) throw new Error("Setting cannot be changed from here.");
  const error = rule.validate(value);
  if (error) throw new Error(error);
  const stored = get<Record<string, string>>("settings", {});
  set("settings", { ...stored, [key]: value });
  return { key, value };
}

// Backend adapters
export const listPendingVerifications: typeof demo_listPendingVerifications = (...args) => backendEnabled ? remote("admin.listPendingVerifications", args) : demo_listPendingVerifications(...args);
export const approveProvider: typeof demo_approveProvider = (...args) => backendEnabled ? remote("admin.approveProvider", args) : demo_approveProvider(...args);
export const rejectProvider: typeof demo_rejectProvider = (...args) => backendEnabled ? remote("admin.rejectProvider", args) : demo_rejectProvider(...args);
export const listDisputes: typeof demo_listDisputes = (...args) => backendEnabled ? remote("admin.listDisputes", args) : demo_listDisputes(...args);
export const raiseDispute: typeof demo_raiseDispute = (...args) => backendEnabled ? remote("admin.raiseDispute", args) : demo_raiseDispute(...args);
export const resolveDispute: typeof demo_resolveDispute = (...args) => backendEnabled ? remote("admin.resolveDispute", args) : demo_resolveDispute(...args);
export const listServiceRequests: typeof demo_listServiceRequests = (...args) => backendEnabled ? remote("admin.listServiceRequests", args) : demo_listServiceRequests(...args);
export const listSettings: typeof demo_listSettings = (...args) => backendEnabled ? remote("admin.listSettings", args) : demo_listSettings(...args);
export const updateSetting: typeof demo_updateSetting = (...args) => backendEnabled ? remote("admin.updateSetting", args) : demo_updateSetting(...args);
