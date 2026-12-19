"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getMyProvider } from "@/lib/storage/repositories/providers";
import { acceptOffer, declineOffer, getOfferForProvider } from "@/lib/storage/repositories/requests";
import type { Provider, ServiceOffer } from "@/lib/storage/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";

// One offer, scoped to its recipient. Precise household details stay hidden
// until the visit is confirmed — the family-facing card shows only the
// broad area here.
export default function ProviderOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const user = useRequireRole("provider");
  const [provider, setProvider] = useState<Provider | null | undefined>(undefined);
  const [offer, setOffer] = useState<ServiceOffer | null>(null);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function poll() {
      try {
        const p = provider ?? (await getMyProvider(user!.id));
        if (!active) return;
        if (provider === undefined) setProvider(p);
        if (!p) return;
        const value = await getOfferForProvider(p.id, id);
        if (active) { setOffer(value); setClosed(false); timer.current = setTimeout(poll, 5000); }
      } catch (e) {
        // A closed offer (accepted elsewhere, declined, expired, withdrawn)
        // surfaces as a friendly state, not a raw error.
        if (active) {
          const message = e instanceof Error ? e.message : "Unable to load this offer.";
          if (message.toLowerCase().includes("closed") || message.toLowerCase().includes("unavailable")) setClosed(true);
          else setError(message);
        }
      }
    }
    void poll();
    return () => { active = false; if (timer.current) clearTimeout(timer.current); };
  }, [id, user, provider]);

  if (!user) return null;
  if (error) return <LoadError error={error} />;
  if (provider === undefined || (provider && !offer && !closed)) return null;

  async function respond(accept: boolean) {
    if (!provider) return;
    setBusy(accept ? "accept" : "decline"); setError("");
    try {
      if (accept) {
        const booking = await acceptOffer(provider.id, id);
        router.push(`/provider/bookings/${booking.id}`);
      } else {
        await declineOffer(provider.id, id);
        router.push("/provider/offers");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't update this offer. Please try again.");
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 py-8">
      <Link href="/provider/offers" className="inline-flex min-h-tap items-center gap-2 self-start text-sm font-semibold text-accent-text">
        <ArrowLeft className="h-4 w-4" /> All offers
      </Link>

      {closed ? (
        <Card className="flex flex-col gap-3" aria-live="polite">
          <p className="text-lg font-semibold text-text-primary">This offer has closed</p>
          <p className="text-sm leading-sm text-text-secondary">Another caretaker accepted the request, the family changed or withdrew it, or the response window ended.</p>
          <Link href="/provider/offers" className="text-sm font-semibold text-accent-text underline underline-offset-4">See your open offers</Link>
        </Card>
      ) : offer?.status === "accepted" ? (
        <Card className="flex flex-col gap-3" aria-live="polite">
          <p className="text-lg font-semibold text-text-primary">You accepted this visit</p>
          <p className="text-sm leading-sm text-text-secondary">The booking is confirmed — the family&apos;s address and care details are on the booking.</p>
          {offer.booking_id && <Link href={`/provider/bookings/${offer.booking_id}`} className="text-sm font-semibold text-accent-text underline underline-offset-4">Open the booking</Link>}
        </Card>
      ) : offer?.status === "declined" ? (
        <Card className="flex flex-col gap-3" aria-live="polite">
          <p className="text-lg font-semibold text-text-primary">You declined this offer</p>
          <p className="text-sm leading-sm text-text-secondary">Nothing else is needed — it won&apos;t count against you.</p>
          <Link href="/provider/offers" className="text-sm font-semibold text-accent-text underline underline-offset-4">See your open offers</Link>
        </Card>
      ) : offer && offer.status !== "open" ? (
        <Card className="flex flex-col gap-3" aria-live="polite">
          <p className="text-lg font-semibold text-text-primary">This offer has closed</p>
          <p className="text-sm leading-sm text-text-secondary">Another caretaker accepted the request, the family changed or withdrew it, or the response window ended.</p>
          <Link href="/provider/offers" className="text-sm font-semibold text-accent-text underline underline-offset-4">See your open offers</Link>
        </Card>
      ) : offer && (
        <>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">{offer.service === "caregiver" ? "Elder care visit" : "Babysitting visit"}</h1>
            <p className="mt-1 text-sm text-text-secondary">Accept to confirm this booking — another caretaker may accept first.</p>
          </div>

          <Card className="flex flex-col gap-2 text-sm">
            <Row label="For" value={`${offer.recipient_name ?? "Care recipient"} (${offer.recipient_type === "child" ? "child" : "elder"})`} />
            <Row label="Area" value={offer.area ?? "—"} />
            <Row label="When" value={offer.scheduled_at ? new Date(offer.scheduled_at).toLocaleString() : "—"} />
            <Row label="Length" value={`${offer.duration_hours} hour${offer.duration_hours === 1 ? "" : "s"}`} />
            {offer.earnings_paise !== undefined && <Row label="You earn" value={`₹${(offer.earnings_paise / 100).toFixed(0)}`} />}
          </Card>

          <p className="flex items-start gap-1.5 text-xs leading-sm text-text-secondary">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" /> The exact address and household details are shared after you accept.
          </p>

          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy !== null} onClick={() => respond(false)} className="flex-1">Decline</Button>
            <Button disabled={busy !== null} onClick={() => respond(true)} className="flex-1">{busy === "accept" ? "Accepting…" : "Accept"}</Button>
          </div>
        </>
      )}
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="shrink-0 text-text-secondary">{label}</span>
      <span className="break-words text-right font-medium text-text-primary">{value}</span>
    </div>
  );
}
