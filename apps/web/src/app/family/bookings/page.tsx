"use client";

import { backendEnabled } from "@/lib/backend/config";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarX } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getFamilyProfile } from "@/lib/storage/repositories/families";
import { listBookingsForFamily, listLocalBookingsForFamily } from "@/lib/storage/repositories/bookings";
import { listServiceRequestsForFamily } from "@/lib/storage/repositories/requests";
import { isDevelopmentProviderId } from "@/lib/development-providers";
import { getProvider } from "@/lib/storage/repositories/providers";
import { getServiceByType } from "@/lib/services";
import { Loader2 } from "lucide-react";
import type { Booking, Provider, ServiceRequest } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { EmptyState } from "@/components/ui/EmptyState";
import { BookingStatusBadge } from "@/components/ui/BookingStatusBadge";

const UPCOMING: Booking["status"][] = ["requested", "confirmed", "in_progress"];
const OPEN_REQUEST_STATUSES: ServiceRequest["status"][] = ["open"];

export default function FamilyBookingsPage() {
  const user = useRequireRole("family");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [providers, setProviders] = useState<Record<string, Provider>>({});
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function poll() {
      try {
        const family = await getFamilyProfile(user!.id);
        if (!family || !active) return;
        const list = await listBookingsForFamily(family.id);
        // Demo-provider bookings live on this device even in backend mode —
        // merge them in so the test visit is still visible afterwards.
        const local = backendEnabled
          ? (await listLocalBookingsForFamily(family.id)).filter((b) => isDevelopmentProviderId(b.provider_id))
          : [];
        const open = await listServiceRequestsForFamily(family.id);
        if (!active) return;
        setBookings([...local, ...list]);
        setRequests(open);
        const entries = await Promise.all(
          [...new Set(list.map((b) => b.provider_id).filter((id): id is string => !!id))].map(async (bid) => [bid, await getProvider(bid)] as const),
        );
        if (active) setProviders(Object.fromEntries(entries.filter(([, p]) => p) as [string, Provider][]));
        if (active && open.some((r) => r.status === "open")) setTimeout(() => { if (active) void poll(); }, 5000);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Unable to load your bookings.");
      }
    }
    void poll();
    return () => { active = false; };
  }, [user]);

  if (!user) return null;
  if (error) return <LoadError error={error} />;

  const filtered = bookings.filter((b) => (tab === "upcoming" ? UPCOMING.includes(b.status) : !UPCOMING.includes(b.status)));
  const openRequests = requests.filter((r) => (tab === "upcoming" ? OPEN_REQUEST_STATUSES.includes(r.status) : !OPEN_REQUEST_STATUSES.includes(r.status)));

  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col gap-4 px-6 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">My bookings</h1>

      <div className="flex gap-2 border-b border-border">
        <TabButton label="Upcoming" active={tab === "upcoming"} onClick={() => setTab("upcoming")} />
        <TabButton label="Past" active={tab === "past"} onClick={() => setTab("past")} />
      </div>

      {filtered.length === 0 && openRequests.length === 0 ? (
        <EmptyState
          icon={CalendarX}
          title={tab === "upcoming" ? "No upcoming bookings" : "No past bookings"}
          body={tab === "upcoming" ? "Request a care service to book your first visit." : "Completed and cancelled bookings will show up here."}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {openRequests.map((r) => (
            <Link key={r.id} href={`/family/requests/${r.id}`}>
              <Card className="flex items-center justify-between" aria-live="polite">
                <div>
                  <p className="font-medium text-text-primary">{getServiceByType(r.service).title}</p>
                  <p className="flex items-center gap-1.5 text-sm text-text-secondary">
                    {r.status === "open" && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />}
                    {r.status === "open" ? "Finding a caretaker · " : ""}{new Date(r.scheduled_at).toLocaleString()}
                  </p>
                </div>
                <span className="rounded-full bg-accent-tint px-3 py-1 text-xs font-semibold text-accent-text">{r.status === "open" ? "Matching" : r.status === "matched" ? "Confirmed" : r.status}</span>
              </Card>
            </Link>
          ))}
          {filtered.map((b) => (
            <Link key={b.id} href={`/family/bookings/${b.id}`}>
              <Card className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-text-primary">
                    {b.provider_id && ["confirmed", "in_progress", "completed", "disputed"].includes(b.status) ? providers[b.provider_id]?.name ?? "Provider" : "Caretaker pending"}
                    {isDevelopmentProviderId(b.provider_id) && <span className="ml-2 rounded-full bg-surface-secondary px-2 py-0.5 text-xs font-medium text-text-secondary">Demo</span>}
                  </p>
                  <p className="text-sm text-text-secondary">{new Date(b.scheduled_at).toLocaleString()}</p>
                </div>
                <BookingStatusBadge status={b.status} />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`min-h-tap border-b-2 px-2 text-sm font-medium ${active ? "border-accent text-text-primary" : "border-transparent text-text-secondary"}`}
    >
      {label}
    </button>
  );
}
