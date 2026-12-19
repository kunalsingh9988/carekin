"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { ArrowLeft, Check, Loader2, MapPin } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getServiceRequest, withdrawServiceRequest } from "@/lib/storage/repositories/requests";
import { getServiceByType } from "@/lib/services";
import type { ServiceRequest } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

const UNAVAILABLE_MESSAGE = "No caretaker is available within 10 km for this service at your selected time.";

// The family's live view of a service request. The poll mirrors the
// notification cadence — reopening the page always shows committed state
// because lazy expiry runs inside the gateway on every read.
export default function FamilyRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const user = useRequireRole("family");
  const [request, setRequest] = useState<ServiceRequest | null | undefined>(undefined);
  const [withdrawing, setWithdrawing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function poll() {
      try {
        const value = await getServiceRequest(id);
        if (!active) return;
        if (value === null) { setRequest(null); return; }
        setRequest(value);
        if (value.status === "open") timer.current = setTimeout(poll, 5000);
      } catch {
        if (active) timer.current = setTimeout(poll, 8000);
      }
    }
    void poll();
    return () => { active = false; if (timer.current) clearTimeout(timer.current); };
  }, [id, user]);

  if (request === null) notFound();
  if (!user || request === undefined) return null;

  const service = getServiceByType(request.service);
  const when = new Date(request.scheduled_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

  async function withdraw() {
    setWithdrawing(true);
    try { setRequest(await withdrawServiceRequest(id)); }
    catch { /* the next poll reflects the committed state */ }
    setWithdrawing(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-8 sm:py-10">
      <Link href="/family/bookings" className="inline-flex min-h-tap items-center gap-2 self-start text-sm font-semibold text-accent-text">
        <ArrowLeft className="h-4 w-4" /> My bookings
      </Link>

      <Card className="flex flex-col gap-2">
        <p className="text-lg font-semibold text-text-primary">{service.title}</p>
        <p className="text-sm text-text-secondary">{when} · {request.duration_hours} hour{request.duration_hours === 1 ? "" : "s"}</p>
        <p className="flex items-start gap-1.5 break-words text-sm text-text-secondary"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{request.address}</p>
      </Card>

      {request.status === "open" && (
        <Card className="flex flex-col items-start gap-3" aria-live="polite">
          <p className="flex items-center gap-2 text-base font-semibold text-text-primary">
            <Loader2 className="h-5 w-5 animate-spin text-accent-text" /> Finding a caretaker
          </p>
          <p className="text-sm leading-sm text-text-secondary">
            We&apos;ve offered your request to verified {service.type === "caregiver" ? "elder caregivers" : "babysitters"} who are free
            for the whole visit and within 10 km. The first one to accept becomes your caretaker — usually within minutes.
          </p>
          <Button variant="secondary" disabled={withdrawing} onClick={withdraw}>Withdraw request</Button>
        </Card>
      )}

      {(request.status === "unavailable" || request.status === "expired") && (
        <Card className="flex flex-col items-start gap-3" aria-live="polite">
          <p className="text-base font-semibold text-text-primary">{UNAVAILABLE_MESSAGE}</p>
          <p className="text-sm leading-sm text-text-secondary">Your recipient and service are kept — pick a new time or update the visit address and we&apos;ll offer it again.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => router.push(`/family/requests/${request.id}/edit?focus=time`)}>Change time</Button>
            <Button variant="secondary" onClick={() => router.push(`/family/requests/${request.id}/edit?focus=address`)}>Edit visit address</Button>
            <Button variant="ghost" disabled={withdrawing} onClick={withdraw}>Withdraw request</Button>
          </div>
        </Card>
      )}

      {request.status === "matched" && request.booking_id && (
        <Card className="flex flex-col items-start gap-3" aria-live="polite">
          <p className="flex items-center gap-2 text-base font-semibold text-verified"><Check className="h-5 w-5" /> Booking confirmed</p>
          <p className="text-sm leading-sm text-text-secondary">A verified caretaker accepted your request.</p>
          <Link href={`/family/bookings/${request.booking_id}`} className="inline-flex min-h-tap items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover">
            View booking &amp; assigned caretaker
          </Link>
        </Card>
      )}

      {request.status === "withdrawn" && (
        <Card aria-live="polite">
          <p className="text-base font-semibold text-text-primary">Request withdrawn</p>
          <p className="mt-2 text-sm text-text-secondary">
            No booking was created.{" "}
            <Link href={`/request/${service.slug}`} className="font-semibold text-accent-text underline underline-offset-4">Request {service.title.toLowerCase()} again</Link>
          </p>
        </Card>
      )}
    </main>
  );
}
