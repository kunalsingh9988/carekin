// Guest-only service-request selection, held OUTSIDE the repository layer
// on purpose — this is not a domain record until a real `service_requests`
// row is created. Expires after ~24h so a stale guest selection from days
// ago never silently resurfaces (Guardrails, Section 7).
import { get, set, remove } from "./client";

const REQUEST_KEY = "pendingRequest";
const REFERRAL_KEY = "pendingReferral";
const CHILD_KEY = "pendingChildRecipient";
const EXPIRY_MS = 24 * 60 * 60 * 1000;

// The guest's service-request selection (service + slot + visit address +
// recipient), held outside the repository layer until the server creates a
// real `service_requests` row.
export interface PendingRequest {
  service: "caregiver" | "babysitter";
  scheduledDate: string;
  scheduledTime: string;
  durationHours: number;
  address?: string;
  latitude?: number;
  longitude?: number;
  careRecipientId?: string;
  createdAt: string;
}

export function getPendingRequest(): PendingRequest | null {
  const value = get<PendingRequest | null>(REQUEST_KEY, null);
  if (!value) return null;
  if (Date.now() - new Date(value.createdAt).getTime() > EXPIRY_MS) {
    remove(REQUEST_KEY);
    return null;
  }
  return value;
}

export function setPendingRequest(partial: Partial<PendingRequest>): PendingRequest {
  const existing = getPendingRequest();
  const merged = { ...existing, ...partial, createdAt: existing?.createdAt ?? new Date().toISOString() } as PendingRequest;
  set(REQUEST_KEY, merged);
  return merged;
}

export function clearPendingRequest(): void {
  remove(REQUEST_KEY);
}

// Referral code captured on landing (`/services?ref=…`, legacy
// `/search?ref=…`). Session state, not URL state, because the code must
// survive the whole service → request → signup → profile journey; URLs
// don't carry params across plain <Link> navigations. Consumed (and
// cleared) when the new family's profile is created in /request/[slug].
export interface PendingReferral {
  code: string;
  createdAt: string;
}

export function setPendingReferral(code: string): void {
  const existing = getPendingReferral();
  if (existing?.code === code) return;
  set(REFERRAL_KEY, { code, createdAt: new Date().toISOString() });
}

export function getPendingReferral(): PendingReferral | null {
  const value = get<PendingReferral | null>(REFERRAL_KEY, null);
  if (!value) return null;
  if (Date.now() - new Date(value.createdAt).getTime() > EXPIRY_MS) {
    remove(REFERRAL_KEY);
    return null;
  }
  return value;
}

export function clearPendingReferral(): void {
  remove(REFERRAL_KEY);
}

// Child care-recipient details between /profile and /consent — kept in
// session state rather than the URL so a minor's name never sits in the
// address bar or browser history (PII hygiene, DPDP).
export interface PendingChildRecipient {
  familyId: string;
  name: string;
  notes: string;
}

export function setPendingChildRecipient(value: PendingChildRecipient): void {
  set(CHILD_KEY, value);
}

export function getPendingChildRecipient(): PendingChildRecipient | null {
  return get<PendingChildRecipient | null>(CHILD_KEY, null);
}

export function clearPendingChildRecipient(): void {
  remove(CHILD_KEY);
}
