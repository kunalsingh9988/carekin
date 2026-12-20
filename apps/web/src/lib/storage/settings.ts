// Platform knobs mirrored from carekin.settings. DEFAULT_SETTINGS matches
// the seeded SQL values; EDITABLE_SETTINGS is the single allowlist used by
// the admin Settings page and demo_updateSetting — the server enforces the
// same allowlist inside admin.updateSetting.
import { HOURLY_RATE_PAISE, DEFAULT_COMMISSION_RATE } from "../business";
import { get } from "./client";

export const DEFAULT_SETTINGS: Record<string, string> = {
  hourly_rate_paise: String(HOURLY_RATE_PAISE),
  commission_percent: String(Math.round(DEFAULT_COMMISSION_RATE * 100)),
  offer_window_seconds: "1800",
  coverage_open_everywhere: "true",
  coverage_areas_json: "[]",
};

export interface EditableSetting {
  key: string;
  label: string;
  help: string;
  kind: "number" | "boolean" | "json";
  validate: (value: string) => string | null;
}

const wholeNumber = (min: number, max: number, label: string) => (v: string) => {
  const t = v.trim();
  if (!/^\d+$/.test(t)) return `Enter a whole number for ${label}.`;
  const n = Number(t);
  return n >= min && n <= max ? null : `${label} must be between ${min} and ${max}.`;
};

export const EDITABLE_SETTINGS: EditableSetting[] = [
  {
    key: "hourly_rate_paise",
    label: "Hourly rate (paise)",
    help: "Quoted per hour before platform commission — 60000 paise = ₹600/hr.",
    kind: "number",
    validate: wholeNumber(1, 10_000_000, "Hourly rate"),
  },
  {
    key: "commission_percent",
    label: "Platform commission (%)",
    help: "Whole percent kept from each booking's visit total.",
    kind: "number",
    validate: wholeNumber(0, 100, "Commission"),
  },
  {
    key: "offer_window_seconds",
    label: "Offer window (seconds)",
    help: "How long caretakers have to accept a request before it expires.",
    kind: "number",
    validate: wholeNumber(60, 86_400, "Offer window"),
  },
  {
    key: "coverage_open_everywhere",
    label: "Coverage open everywhere",
    help: "true = every location passes the availability check (building phase). false = only locations inside a coverage area pass.",
    kind: "boolean",
    validate: (v) => (v.trim() === "true" || v.trim() === "false" ? null : "Choose true or false."),
  },
  {
    key: "coverage_areas_json",
    label: "Coverage areas (JSON)",
    help: 'Used when coverage is restricted. Entries: [{"name":"Bengaluru","latitude":12.9716,"longitude":77.5946,"radius_km":40}]',
    kind: "json",
    validate: (v) => {
      try {
        const parsed = JSON.parse(v);
        if (!Array.isArray(parsed)) return "Enter a JSON array of coverage areas.";
        for (const e of parsed) {
          if (!e || typeof e.name !== "string" || typeof e.latitude !== "number" || typeof e.longitude !== "number") return "Each area needs name, latitude and longitude.";
        }
        return null;
      } catch {
        return "Enter valid JSON.";
      }
    },
  },
];

// Merged view of the demo settings store (defaults + overrides).
export function getDemoSettings(): Record<string, string> {
  return { ...DEFAULT_SETTINGS, ...get<Record<string, string>>("settings", {}) };
}
