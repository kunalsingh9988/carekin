import { beforeEach, describe, expect, it } from "vitest";
import { clearLocalStorage, installLocalStorageMock } from "../storage-mock";
import { get, set } from "../client";
import type { ServiceOffer, ServiceRequest } from "../types";
import { listServiceRequests, listSettings, updateSetting } from "./admin";
import { checkCoverage } from "./requests";

installLocalStorageMock();

const request = (over: Partial<ServiceRequest> = {}): ServiceRequest => ({
  id: "req-1",
  family_id: "fam-1",
  care_recipient_id: "rec-1",
  service: "caregiver",
  address: "221 Baker Lane, Koramangala, Bengaluru",
  latitude: 12.93,
  longitude: 77.61,
  scheduled_at: "2026-12-25T10:00:00.000Z",
  ends_at: "2026-12-25T13:00:00.000Z",
  duration_hours: 3,
  amount_paise: 180000,
  commission_paise: 32400,
  status: "open",
  expires_at: "2026-12-24T10:00:00.000Z",
  booking_id: null,
  request_key: "k1",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
  ...over,
});

const offer = (id: string, status: ServiceOffer["status"]): ServiceOffer => ({
  id,
  request_id: "req-1",
  provider_id: `provider-${id}`,
  status,
  created_at: "2026-12-20T09:01:00.000Z",
  responded_at: null,
});

describe("admin service-request funnel view", () => {
  beforeEach(clearLocalStorage);

  it("lists every request with per-status offer tallies and a broad area", async () => {
    set("families", [{ id: "fam-1", name: "Priya Sharma" }]);
    set("serviceRequests", [request(), request({ id: "req-2", status: "withdrawn", created_at: "2026-12-19T09:00:00.000Z" })]);
    set("serviceOffers", [offer("o1", "open"), offer("o2", "open"), offer("o3", "declined"), offer("o4", "closed")]);

    const list = await listServiceRequests();
    expect(list).toHaveLength(2);
    const first = list[0];
    expect(first.id).toBe("req-1");
    expect(first.family_name).toBe("Priya Sharma");
    expect(first.area).toBe("Koramangala, Bengaluru"); // house number stripped
    expect(first.offers_open).toBe(2);
    expect(first.offers_declined).toBe(1);
    expect(first.offers_closed).toBe(1);
    expect(first.offers_accepted).toBe(0);
    expect((first as unknown as Record<string, unknown>).address).toBeUndefined();
  });
});

describe("platform settings", () => {
  beforeEach(clearLocalStorage);

  it("returns defaults merged with stored overrides", async () => {
    const defaults = await listSettings();
    expect(defaults.find((s) => s.key === "hourly_rate_paise")?.value).toBe("60000");
    expect(defaults.find((s) => s.key === "coverage_open_everywhere")?.value).toBe("true");

    set("settings", { commission_percent: "20" });
    const merged = await listSettings();
    expect(merged.find((s) => s.key === "commission_percent")?.value).toBe("20");
    expect(merged.find((s) => s.key === "hourly_rate_paise")?.value).toBe("60000");
  });

  it("validates and persists edits through the allowlist", async () => {
    await expect(updateSetting("jwt_secret", "x")).rejects.toThrow("cannot be changed");
    await expect(updateSetting("hourly_rate_paise", "abc")).rejects.toThrow("whole number");
    await expect(updateSetting("commission_percent", "150")).rejects.toThrow("between 0 and 100");
    await expect(updateSetting("coverage_open_everywhere", "yes")).rejects.toThrow("true or false");
    await expect(updateSetting("coverage_areas_json", "{not json")).rejects.toThrow("valid JSON");
    await expect(updateSetting("coverage_areas_json", '[{"name":"x"}]')).rejects.toThrow("latitude");

    const saved = await updateSetting("offer_window_seconds", "3600");
    expect(saved).toEqual({ key: "offer_window_seconds", value: "3600" });
    expect(get<Record<string, string>>("settings", {}).offer_window_seconds).toBe("3600");
  });

  it("wires coverage flips through the settings store end to end", async () => {
    expect((await checkCoverage(28.61, 77.2)).available).toBe(true); // open phase
    await updateSetting("coverage_open_everywhere", "false");
    await updateSetting("coverage_areas_json", JSON.stringify([{ name: "Raipur", latitude: 21.2514, longitude: 81.6296, radius_km: 30 }]));
    expect(await checkCoverage(21.26, 81.63)).toEqual({ available: true, area: "Raipur" });
    expect((await checkCoverage(28.61, 77.2)).available).toBe(false); // Delhi
  });
});
