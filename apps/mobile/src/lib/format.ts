import type { BookingStatus, ProviderType, ServiceRequestStatus } from "../api/types";

export function inr(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

const DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const TIME_FMT = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export function fmtDate(iso: string): string {
  return DATE_FMT.format(new Date(iso));
}
export function fmtTime(iso: string): string {
  return TIME_FMT.format(new Date(iso));
}
export function fmtDateTime(iso: string): string {
  return `${fmtDate(iso)}, ${fmtTime(iso)}`;
}

export function serviceLabel(type: ProviderType): string {
  return type === "caregiver" ? "Elder care" : "Babysitting";
}

export function requestStatusLabel(status: ServiceRequestStatus): string {
  return {
    open: "Finding a caretaker",
    matched: "Matched — booking confirmed",
    unavailable: "No caretaker available",
    expired: "Request expired",
    withdrawn: "Withdrawn",
  }[status];
}

export function bookingStatusLabel(status: BookingStatus): string {
  return {
    requested: "Awaiting response",
    confirmed: "Confirmed",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    disputed: "Disputed",
  }[status];
}

// India time — the wizard treats the entered date/time as IST (server
// availability windows are evaluated in Asia/Kolkata, matching the web).
export function istIso(dateYYYYMMDD: string, hh: number, mm: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dateYYYYMMDD}T${pad(hh)}:${pad(mm)}:00+05:30`;
}

export function toYYYYMMDD(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
