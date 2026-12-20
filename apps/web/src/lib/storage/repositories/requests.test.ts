import { beforeEach, describe, expect, it } from "vitest";
import { clearLocalStorage, installLocalStorageMock } from "../storage-mock";
import { get, set } from "../client";
import type { AvailabilityDay } from "./workspace";
import type {
  Booking,
  CareRecipient,
  FamilyProfile,
  Notification,
  ParentalConsent,
  Provider,
  ServiceOffer,
  ServiceRequest,
} from "../types";
import {
  acceptOffer,
  checkCoverage,
  createServiceRequest,
  declineOffer,
  eligibleDemoProviders,
  getAssignedProvider,
  getServiceRequest,
  getOfferForProvider,
  listOffersForProvider,
  listServiceRequestsForFamily,
  withdrawServiceRequest,
} from "./requests";

installLocalStorageMock();

const familyUser = { id: "family1", role: "family" as const, phone: "", created_at: "" };
const otherFamilyUser = { id: "family2", role: "family" as const, phone: "", created_at: "" };

// 10 km expressed as a latitude delta on the repo's haversine (R = 6371 km).
const LAT_AT_10KM = (10 / 6371) * (180 / Math.PI);
const LAT_INSIDE = 0.0899; // ≈ 9,996 m
const LAT_OUTSIDE = 0.09; // ≈ 10,008 m

const fullWeek: AvailabilityDay[] = Array.from({ length: 7 }, (_, day) => ({
  day,
  enabled: true,
  start: "06:00",
  end: "22:00",
}));

const provider = (id: string, latitude = 0, longitude = 0, over: Partial<Provider> = {}): Provider => ({
  id,
  user_id: `${id}-user`,
  type: "caregiver",
  name: `Provider ${id}`,
  phone: `+9100000${id}`,
  bio: null,
  service_radius_km: 10,
  latitude,
  longitude,
  verification_status: "approved",
  photo_seed: "demo",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...over,
});

const family: FamilyProfile = { id: "f1", user_id: "family1", name: "Demo Family", address: "12 Park Street, Kolkata", latitude: 0, longitude: 0, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" };
const elder: CareRecipient = { id: "rec-1", family_id: "f1", type: "elder", name: "Grandma, 82", notes: null, parental_consent_id: null, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" };
const child: CareRecipient = { id: "rec-2", family_id: "f1", type: "child", name: "Kid, 6", notes: null, parental_consent_id: "cons-1", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" };
const consent: ParentalConsent = { id: "cons-1", care_recipient_id: "rec-2", consented_by: "family1", method: "in_app_checkbox", consented_by_name: "Demo Family", consented_at: "2026-01-01T00:00:00.000Z", withdrawn_at: null };

// A visit 10:00–12:00 IST two days out — inside the full-week availability
// window regardless of which weekday it lands on.
const scheduledAt = () => {
  const d = new Date(Date.now() + 2 * 86400000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 4, 30)).toISOString();
};

const requestInput = (over: Partial<Parameters<typeof createServiceRequest>[0]> = {}) => ({
  familyId: "f1",
  careRecipientId: "rec-1",
  service: "caregiver" as const,
  address: "12 Park Street, Kolkata",
  latitude: 0,
  longitude: 0,
  scheduledAt: scheduledAt(),
  durationHours: 2,
  ...over,
});

const seed = (providers: Provider[], extra: { availability?: Record<string, AvailabilityDay[]>; bookings?: Booking[] } = {}) => {
  set("providers", providers);
  set("families", [family]);
  set("careRecipients", [elder]);
  set("bookings", extra.bookings ?? []);
  set("availability", extra.availability ?? Object.fromEntries(providers.map((p) => [p.id, fullWeek])));
};

const openRequest = async (providers: Provider[], over: Partial<Parameters<typeof createServiceRequest>[0]> = {}) => {
  seed(providers);
  return createServiceRequest(requestInput(over));
};

describe("service request matching — distance and availability", () => {
  beforeEach(clearLocalStorage);

  it("includes a provider just inside 10 km and exactly at the boundary", async () => {
    const request = await openRequest([provider("inside", LAT_INSIDE), provider("edge", LAT_AT_10KM)]);
    const eligible = eligibleDemoProviders(request);
    expect(eligible.map((p) => p.id).sort()).toEqual(["edge", "inside"]);
    expect(eligible.find((p) => p.id === "edge")!.distance_km * 1000).toBeCloseTo(10_000, 0);
  });

  it("excludes a provider just outside 10 km", async () => {
    const request = await openRequest([provider("far", LAT_OUTSIDE)]);
    expect(eligibleDemoProviders(request)).toEqual([]);
    expect(request.status).toBe("unavailable");
  });

  it("excludes the wrong service type, unapproved status, missing coordinates and demo profiles", async () => {
    const request = await openRequest([
      provider("sitter", 0, 0, { type: "babysitter" }),
      provider("pending", 0, 0, { verification_status: "pending" }),
      provider("rejected", 0, 0, { verification_status: "rejected" }),
      provider("nocords", NaN, NaN),
      provider("demo-carekin-caregiver-01", 0, 0),
      provider("ok", LAT_INSIDE),
    ]);
    expect(eligibleDemoProviders(request).map((p) => p.id)).toEqual(["ok"]);
  });

  it("excludes partial-slot availability and overlapping bookings", async () => {
    const narrow: AvailabilityDay[] = fullWeek.map((d) => ({ ...d, start: "10:30", end: "11:00" }));
    const conflicting: Booking = {
      id: "b-conflict",
      family_id: "f1",
      provider_id: "busy",
      care_recipient_id: "rec-1",
      type: "one_off",
      status: "confirmed",
      scheduled_at: scheduledAt(),
      duration_hours: 2,
      amount_paise: 120000,
      commission_paise: 21600,
      subscription_id: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    seed([provider("narrow", 0, 0), provider("busy", 0, 0), provider("free", LAT_INSIDE)], {
      availability: { narrow, busy: fullWeek, free: fullWeek },
      bookings: [conflicting],
    });
    const request = await createServiceRequest(requestInput());
    expect(eligibleDemoProviders(request).map((p) => p.id)).toEqual(["free"]);
  });

  it("rejects an unresolvable address as a correction prompt, distinct from zero matches", async () => {
    seed([provider("ok", 0, 0)]);
    await expect(createServiceRequest(requestInput({ latitude: NaN }))).rejects.toThrow("pin this address");
    await expect(createServiceRequest(requestInput({ latitude: 95 }))).rejects.toThrow("pin this address");
  });
});

describe("service request lifecycle", () => {
  beforeEach(clearLocalStorage);

  it("fans out offers to eligible providers and notifies each of them", async () => {
    const request = await openRequest([provider("p1", LAT_INSIDE), provider("p2", LAT_AT_10KM)]);
    expect(request.status).toBe("open");
    expect(request.open_offers).toBe(2);
    expect(request.expires_at).toBeTruthy();
    const offers = get<ServiceOffer[]>("serviceOffers", []);
    expect(offers).toHaveLength(2);
    expect(offers.every((o) => o.status === "open")).toBe(true);
    const notified = get<Notification[]>("notifications", []).filter((n) => n.type === "service_offer");
    expect(notified).toHaveLength(2);
  });

  it("dedupes a retried submit with the same request key", async () => {
    const input = requestInput({ requestKey: "retry-1" });
    const first = await openRequest([provider("p1")], input);
    const second = await createServiceRequest(input);
    expect(second.id).toBe(first.id);
    expect((await listServiceRequestsForFamily("f1"))).toHaveLength(1);
    expect(get<Booking[]>("bookings", [])).toHaveLength(0);
  });

  it("accepts one offer, confirms the booking and closes competing offers", async () => {
    const request = await openRequest([provider("p1", LAT_INSIDE), provider("p2", LAT_AT_10KM)]);
    const [offer] = await listOffersForProvider("p1");
    const booking = await acceptOffer("p1", offer.id);
    expect(booking.status).toBe("confirmed");
    expect(booking.provider_id).toBe("p1");
    expect(booking.scheduled_at).toBe(request.scheduled_at);

    const resolved = await getServiceRequest(request.id);
    expect(resolved!.status).toBe("matched");
    expect(resolved!.booking_id).toBe(booking.id);

    const offers = get<ServiceOffer[]>("serviceOffers", []);
    expect(offers.find((o) => o.provider_id === "p1")!.status).toBe("accepted");
    expect(offers.find((o) => o.provider_id === "p2")!.status).toBe("closed");
    expect(get<Booking[]>("bookings", [])).toHaveLength(1);

    const familyNotice = get<Notification[]>("notifications", []).filter((n) => n.user_id === "family1" && n.type === "booking_confirmed");
    expect(familyNotice).toHaveLength(1);
  });

  it("rejects a second accept on an already-matched request", async () => {
    await openRequest([provider("p1", LAT_INSIDE), provider("p2", LAT_AT_10KM)]);
    const [o1] = await listOffersForProvider("p1");
    const [o2] = await listOffersForProvider("p2");
    await acceptOffer("p1", o1.id);
    await expect(acceptOffer("p2", o2.id)).rejects.toThrow("closed");
    expect((await getOfferForProvider("p2", o2.id)).status).toBe("closed");
    expect(get<Booking[]>("bookings", [])).toHaveLength(1);
  });

  it("marks the request unavailable once every offer is declined", async () => {
    const request = await openRequest([provider("p1"), provider("p2")]);
    const [o1] = await listOffersForProvider("p1");
    const [o2] = await listOffersForProvider("p2");
    await declineOffer("p1", o1.id);
    expect((await getServiceRequest(request.id))!.status).toBe("open");
    await declineOffer("p2", o2.id);
    expect((await getServiceRequest(request.id))!.status).toBe("unavailable");
    expect(get<Booking[]>("bookings", [])).toHaveLength(0);
  });

  it("never auto-accepts a provider who declined — the next open offer wins", async () => {
    const request = await openRequest([provider("p1"), provider("p2", LAT_INSIDE)]);
    const [o1] = await listOffersForProvider("p1");
    await declineOffer("p1", o1.id);
    // Age the request past the simulated response window, then read it.
    set("serviceRequests", get<ServiceRequest[]>("serviceRequests", []).map((r) => ({ ...r, created_at: new Date(Date.now() - 60_000).toISOString() })));
    const resolved = await getServiceRequest(request.id);
    expect(resolved!.status).toBe("matched");
    const offers = get<ServiceOffer[]>("serviceOffers", []);
    expect(offers.find((o) => o.provider_id === "p1")!.status).toBe("declined");
    expect(offers.find((o) => o.provider_id === "p2")!.status).toBe("accepted");
    expect(get<Booking[]>("bookings", []).map((b) => b.provider_id)).toEqual(["p2"]);
  });

  it("withdraw closes outstanding offers and a stale accept sees a closed offer", async () => {
    const request = await openRequest([provider("p1")]);
    const [offer] = await listOffersForProvider("p1");
    const withdrawn = await withdrawServiceRequest(request.id);
    expect(withdrawn.status).toBe("withdrawn");
    await expect(acceptOffer("p1", offer.id)).rejects.toThrow("closed");
  });

  it("expires an unanswered request on the next read, even without a live tab", async () => {
    const request = await openRequest([provider("p1")]);
    set("serviceRequests", get<ServiceRequest[]>("serviceRequests", []).map((r) => ({ ...r, expires_at: new Date(Date.now() - 1000).toISOString() })));
    const resolved = await getServiceRequest(request.id);
    expect(resolved!.status).toBe("expired");
    expect(get<ServiceOffer[]>("serviceOffers", []).every((o) => o.status !== "open")).toBe(true);
    await expect(listOffersForProvider("p1")).resolves.toEqual([]);
  });
});

describe("assigned caretaker visibility", () => {
  beforeEach(clearLocalStorage);

  it("reveals the profile to the owning family only after a real acceptance", async () => {
    const request = await openRequest([provider("p1", LAT_INSIDE)]);
    const [offer] = await listOffersForProvider("p1");

    await expect(getAssignedProvider(familyUser, "missing")).rejects.toThrow("unavailable");
    const booking = await acceptOffer("p1", offer.id);

    const assigned = await getAssignedProvider(familyUser, booking.id);
    expect(assigned?.name).toBe("Provider p1");
    expect(assigned?.verified).toBe(true);
    expect((assigned as unknown as Record<string, unknown>).phone).toBeUndefined();
    expect((assigned as unknown as Record<string, unknown>).id).toBeUndefined();

    await expect(getAssignedProvider(otherFamilyUser, booking.id)).rejects.toThrow("unavailable");
    // The request record itself never carries a caretaker identity.
    expect("provider_id" in request).toBe(false);
  });

  it("denies the assigned profile while a booking is still unassigned", async () => {
    const booking: Booking = {
      id: "b-pending",
      family_id: "f1",
      provider_id: null,
      care_recipient_id: "rec-1",
      type: "one_off",
      status: "requested",
      scheduled_at: scheduledAt(),
      duration_hours: 2,
      amount_paise: 120000,
      commission_paise: 21600,
      subscription_id: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    seed([provider("p1")], { bookings: [booking] });
    await expect(getAssignedProvider(familyUser, "b-pending")).rejects.toThrow("assigned once");
  });

  it("lets the assigned caretaker see their own assignment", async () => {
    await openRequest([provider("p1")]);
    const [offer] = await listOffersForProvider("p1");
    const booking = await acceptOffer("p1", offer.id);
    const self = await getAssignedProvider({ id: "p1-user", role: "provider", phone: "", created_at: "" }, booking.id);
    expect(self?.name).toBe("Provider p1");
  });
});

describe("recipient and consent rules", () => {
  beforeEach(clearLocalStorage);

  it("requires a matching recipient type and guardian consent for child care", async () => {
    seed([provider("sitter", 0, 0, { type: "babysitter" })]);
    set("careRecipients", [elder, child]);

    await expect(createServiceRequest(requestInput({ service: "babysitter", careRecipientId: "rec-1" }))).rejects.toThrow("matching care recipient");
    await expect(createServiceRequest(requestInput({ service: "babysitter", careRecipientId: "rec-2" }))).rejects.toThrow("Guardian consent");

    set("parentalConsents", [consent]);
    const request = await createServiceRequest(requestInput({ service: "babysitter", careRecipientId: "rec-2" }));
    expect(request.status).toBe("open");
    expect(request.service).toBe("babysitter");
  });

  it("scopes offers to their provider and hides household precision", async () => {
    await openRequest([provider("p1"), provider("p2")]);
    const [offer] = await listOffersForProvider("p1");
    expect(offer.area).toBe("Kolkata");
    expect(offer.recipient_name).toBe("Grandma");
    expect((offer as unknown as Record<string, unknown>).address).toBeUndefined();
    expect((offer as unknown as Record<string, unknown>).latitude).toBeUndefined();
    await expect(listOffersForProvider("stranger")).resolves.toEqual([]);
    await expect(getOfferForProvider("p2", offer.id)).rejects.toThrow("unavailable");
  });
});

describe("coverage check — building phase vs launch", () => {
  beforeEach(clearLocalStorage);

  it("answers available everywhere while coverage_open_everywhere ships", async () => {
    const far = await checkCoverage(21.2514, 81.6296); // Raipur
    const anywhere = await checkCoverage(8.0883, -77.3183); // middle of nowhere
    expect(far).toEqual({ available: true, area: null });
    expect(anywhere).toEqual({ available: true, area: null });
  });

  it("gates by the nearest configured area once the flag flips", async () => {
    set("settings", {
      coverage_open_everywhere: "false",
      coverage_areas_json: JSON.stringify([{ name: "Bengaluru", latitude: 12.9716, longitude: 77.5946, radius_km: 40 }]),
    });
    const inside = await checkCoverage(12.9352, 77.6146); // Koramangala ≈ 5 km
    expect(inside).toEqual({ available: true, area: "Bengaluru" });
    const outside = await checkCoverage(28.6139, 77.209); // Delhi
    expect(outside.available).toBe(false);
    expect(outside.area).toBeNull();
  });

  it("names the nearest matching area when several overlap", async () => {
    set("settings", {
      coverage_open_everywhere: "false",
      coverage_areas_json: JSON.stringify([
        { name: "Wide Karnataka", latitude: 12.9, longitude: 77.6, radius_km: 300 },
        { name: "Bengaluru", latitude: 12.9716, longitude: 77.5946, radius_km: 40 },
      ]),
    });
    const hit = await checkCoverage(12.96, 77.6);
    expect(hit.area).toBe("Bengaluru");
  });
});
