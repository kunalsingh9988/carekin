"use client";

import { useCallback } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { useResource } from "@/lib/hooks/useResource";
import { listServiceRequests } from "@/lib/storage/repositories/admin";
import type { AdminServiceRequest } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageShell, Notice } from "@/components/workspace/PageShell";

const STATUS_TONE: Record<AdminServiceRequest["status"], string> = {
  open: "bg-accent-tint text-accent-text",
  matched: "bg-verified/10 text-verified",
  unavailable: "bg-surface-secondary text-text-secondary",
  expired: "bg-surface-secondary text-text-secondary",
  withdrawn: "bg-surface-secondary text-text-secondary",
};

function offersSummary(r: AdminServiceRequest): string {
  const parts = [
    r.offers_open > 0 && `${r.offers_open} awaiting`,
    r.offers_accepted > 0 && `${r.offers_accepted} accepted`,
    r.offers_declined > 0 && `${r.offers_declined} declined`,
    r.offers_closed > 0 && `${r.offers_closed} closed`,
  ].filter(Boolean) as string[];
  return parts.length ? `${parts.join(" · ")}` : "No offers sent";
}

export default function AdminRequestsPage() {
  const user = useRequireRole("admin");
  const loader = useCallback(async () => (user ? listServiceRequests() : null), [user]);
  const { data, error } = useResource(loader);

  const open = data?.filter((r) => r.status === "open") ?? [];

  return (
    <PageShell title="Service requests" description="Every dispatch request — what was asked, who it reached and how it resolved." back={{ href: "/admin", label: "Operations dashboard" }}>
      {open.length > 0 && <Notice>{open.length} request{open.length === 1 ? "" : "s"} still waiting on caretakers.</Notice>}
      {error ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <Notice>Loading requests…</Notice>
      ) : data.length === 0 ? (
        <EmptyState icon={Inbox} title="No service requests yet" body="Requests created through the services funnel show up here with their offer tallies." />
      ) : (
        <div className="flex flex-col gap-2">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text-primary">
                  {r.service === "caregiver" ? "Elder care" : "Babysitting"} · {r.family_name} · {r.area}
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  {new Date(r.scheduled_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {r.duration_hours}h · ₹{(r.amount_paise / 100).toFixed(0)} · {offersSummary(r)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_TONE[r.status]}`}>{r.status}</span>
                {r.booking_id && <Link href={`/admin/bookings/${r.booking_id}`} className="text-sm font-medium text-accent-text">Booking →</Link>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageShell>
  );
}
