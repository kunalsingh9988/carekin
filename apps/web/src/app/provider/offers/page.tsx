"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarX, Loader2 } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getMyProvider } from "@/lib/storage/repositories/providers";
import { listOffersForProvider } from "@/lib/storage/repositories/requests";
import type { Provider, ServiceOffer } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { EmptyState } from "@/components/ui/EmptyState";

// Service offers addressed to THIS caretaker — each card shows only what a
// decision needs: service, broad area, time, duration, earnings.
export default function ProviderOffersPage() {
  const user = useRequireRole("provider");
  const [provider, setProvider] = useState<Provider | null | undefined>(undefined);
  const [offers, setOffers] = useState<ServiceOffer[] | null>(null);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function poll() {
      try {
        const p = await getMyProvider(user!.id);
        if (!active) return;
        setProvider(p);
        if (!p) return;
        const list = await listOffersForProvider(p.id);
        if (!active) return;
        setOffers(list);
        timer.current = setTimeout(poll, 5000);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Unable to load offers.");
      }
    }
    void poll();
    return () => { active = false; if (timer.current) clearTimeout(timer.current); };
  }, [user]);

  if (!user) return null;
  if (error) return <LoadError error={error} />;
  if (provider === null) {
    return (
      <main className="mx-auto flex max-w-md flex-1 items-center justify-center px-6 text-center">
        <p className="text-text-secondary">Finish setting up your provider profile first.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col gap-4 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">Care offers</h1>
        <p className="mt-1 text-sm text-text-secondary">Requests near you that match your service and schedule. The first acceptance confirms the visit.</p>
      </div>

      {offers === null ? (
        <p role="status" className="flex items-center gap-2 text-sm text-text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Loading offers…</p>
      ) : offers.length === 0 ? (
        <EmptyState icon={CalendarX} title="No open offers" body="When a family nearby requests your service during your available hours, it appears here." />
      ) : (
        <div className="flex flex-col gap-3">
          {offers.map((offer) => (
            <Link key={offer.id} href={`/provider/offers/${offer.id}`}>
              <Card className="flex items-center justify-between transition-colors hover:border-accent">
                <div>
                  <p className="font-medium text-text-primary">{offer.service === "caregiver" ? "Elder care" : "Babysitting"} · {offer.recipient_name ?? "Care recipient"}</p>
                  <p className="text-sm text-text-secondary">
                    {offer.area ?? "Your area"} · {offer.scheduled_at ? new Date(offer.scheduled_at).toLocaleString() : ""} · {offer.duration_hours}h
                  </p>
                </div>
                {offer.earnings_paise !== undefined && <p className="price text-sm font-semibold text-verified">₹{(offer.earnings_paise / 100).toFixed(0)}</p>}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
