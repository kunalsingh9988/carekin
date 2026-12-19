"use client";

import { backendEnabled } from "@/lib/backend/config";
import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getServiceRequest, updateServiceRequest } from "@/lib/storage/repositories/requests";
import type { LocationCoordinates } from "@/lib/locations";
import type { ServiceRequest } from "@/lib/storage/types";
import { LocationPicker } from "@/components/onboarding/LocationPicker";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextAreaField } from "@/components/ui/FormField";

function EditForm({ id, focus }: { id: string; focus: string | null }) {
  const router = useRouter();
  const user = useRequireRole("family");
  const [request, setRequest] = useState<ServiceRequest | null | undefined>(undefined);
  const [coords, setCoords] = useState<LocationCoordinates | null>(null);
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    getServiceRequest(id).then((value) => {
      if (!value) { setRequest(null); return; }
      setRequest(value);
      // Prefill in the same clock the visit is booked in — IST online, the
      // device's local time in demo mode.
      const start = new Date(value.scheduled_at);
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: backendEnabled ? "Asia/Kolkata" : undefined, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(start).match(/(\d{4})-(\d{2})-(\d{2}), (\d{2}):(\d{2})/);
      setDate(parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : start.toISOString().slice(0, 10));
      setTime(parts ? `${parts[4]}:${parts[5]}` : `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`);
      setDuration(value.duration_hours);
      setAddress(value.address);
      setCoords({ latitude: value.latitude, longitude: value.longitude });
    }).catch(() => setRequest(null));
  }, [id, user]);

  if (request === null) notFound();
  if (!user || request === undefined) return null;

  const today = new Date().toISOString().slice(0, 10);
  const maxDate = new Date(+new Date() + 180 * 86400000).toISOString().slice(0, 10);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!coords || !address.trim()) return;
    setSubmitting(true); setError("");
    try {
      const updated = await updateServiceRequest(id, {
        scheduledAt: (backendEnabled ? new Date(`${date}T${time}+05:30`) : new Date(`${date}T${time}`)).toISOString(),
        durationHours: duration,
        address: address.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      router.push(`/family/requests/${updated.id}`);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "We couldn't update this request. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-8">
      <Link href={`/family/requests/${id}`} className="inline-flex min-h-tap items-center gap-2 self-start text-sm font-semibold text-accent-text">
        <ArrowLeft className="h-4 w-4" /> Back to request
      </Link>
      <h1 className="text-2xl font-bold text-text-primary">Change this visit</h1>
      <p className="text-sm leading-sm text-text-secondary">Updating offers your request to eligible caretakers again — the service and care recipient stay the same.</p>

      <form onSubmit={submit} className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <p className="text-sm font-semibold text-text-primary">Time and length</p>
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1 text-sm text-text-secondary">
              Date
              <input type="date" min={today} max={maxDate} required autoFocus={focus === "time"} value={date} onChange={(e) => setDate(e.target.value)} className="min-h-tap rounded-md border border-border bg-surface px-4 text-base text-text-primary" />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm text-text-secondary">
              Start time
              <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="min-h-tap rounded-md border border-border bg-surface px-4 text-base text-text-primary" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 6, 8].map((hours) => (
              <button key={hours} type="button" onClick={() => setDuration(hours)} aria-pressed={duration === hours} className={`min-h-tap rounded-full border px-4 text-sm font-medium transition-colors ${duration === hours ? "border-accent bg-accent-tint text-accent-text" : "border-border text-text-secondary"}`}>
                {hours} hour{hours === 1 ? "" : "s"}
              </button>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <p className="text-sm font-semibold text-text-primary">Visit address</p>
          <LocationPicker value={coords} address={address} onChange={setCoords} onAddressConfirmed={setAddress} />
          <TextAreaField label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
        </Card>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" disabled={submitting || !coords || !address.trim()} fullWidth>
          {submitting ? "Updating…" : "Update and find caretakers again"}
        </Button>
      </form>
    </main>
  );
}

function EditPageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  return <EditForm id={id} focus={searchParams.get("focus")} />;
}

export default function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <EditPageInner params={params} />
    </Suspense>
  );
}
