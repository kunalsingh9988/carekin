"use client";

import { Suspense, use, useEffect, useMemo, useState } from "react";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { getService } from "@/lib/services";
import { backendEnabled } from "@/lib/backend/config";
import { getCurrentUser, loginAsDemo, refreshCurrentUser, switchRole } from "@/lib/auth";
import {
  addElderRecipient,
  getCareRecipients,
  getFamilyProfile,
  saveFamilyProfile,
} from "@/lib/storage/repositories/families";
import { checkCoverage, createServiceRequest, getQuote } from "@/lib/storage/repositories/requests";
import {
  getPendingRequest,
  setPendingRequest,
  setPendingChildRecipient,
  clearPendingRequest,
  getPendingReferral,
  clearPendingReferral,
} from "@/lib/storage/session";
import { findFamilyIdByReferralCode, recordReferral } from "@/lib/storage/repositories/referrals";
import { get } from "@/lib/storage/client";
import type { LocationCoordinates } from "@/lib/locations";
import type { CareRecipient, CoverageCheck, CurrentUser, FamilyProfile, ServiceQuote } from "@/lib/storage/types";
import { OnboardingFrame } from "@/components/onboarding/OnboardingFrame";
import { LocationPicker } from "@/components/onboarding/LocationPicker";
import { BackendSignIn } from "@/components/auth/BackendSignIn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextAreaField, TextField } from "@/components/ui/FormField";
import { LoadError } from "@/components/ui/LoadError";

const STEPS = ["Visit details", "Your account", "Care recipient", "Review and send"];
type Step = 1 | 2 | 3 | 4;

// Guest-accessible start — the family configures a SERVICE + slot; no
// caretaker is ever chosen or shown. Session state survives sign-in.
function RequestFlow({ slug, initialStep }: { slug: string; initialStep: Step }) {
  const service = getService(slug)!;
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [blocked, setBlocked] = useState("");
  const [step, setStep] = useState<Step>(initialStep);

  // Step 1 — visit details
  const [coords, setCoords] = useState<LocationCoordinates | null>(null);
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState<number>(2);
  const [coverage, setCoverage] = useState<CoverageCheck | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);

  // Step 3 — family + recipient
  const [family, setFamily] = useState<FamilyProfile | null | undefined>(undefined);
  const [familyName, setFamilyName] = useState("");
  const [familyAddress, setFamilyAddress] = useState("");
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [recipientName, setRecipientName] = useState("");
  const [recipientNotes, setRecipientNotes] = useState("");

  // Step 4 — quote + submit
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Resolve the booking identity exactly like useRequireBookingRole, but
  // lazily — step 1 stays guest-accessible.
  useEffect(() => {
    let active = true;
    if (!backendEnabled) {
      const current = getCurrentUser();
      queueMicrotask(() => { if (active) setUser(current?.role === "family" ? current : loginAsDemo("family")); });
      return () => { active = false; };
    }
    void refreshCurrentUser().then(async (current) => {
      if (!active) return;
      if (!current) { setUser(null); return; }
      if (current.role === "family") { setUser(current); return; }
      if (current.role === "provider") {
        try { setUser(await switchRole("family")); }
        catch (e) { setBlocked(e instanceof Error ? e.message : "We couldn't switch your account to book care."); }
        return;
      }
      setBlocked("Administrator accounts can't book services — sign in with a family or provider account.");
    }).catch(() => { if (active) setUser(null); });
    return () => { active = false; };
  }, []);

  // Prefill + resume from the session-scoped pending request.
  useEffect(() => {
    queueMicrotask(() => {
      const pending = getPendingRequest();
      if (!pending || pending.service !== service.type) return;
      setDate(pending.scheduledDate);
      setTime(pending.scheduledTime);
      setDuration(pending.durationHours);
      if (pending.address) setAddress(pending.address);
      if (pending.latitude !== undefined && pending.longitude !== undefined) setCoords({ latitude: pending.latitude, longitude: pending.longitude });
    });
  }, [service.type]);

  // Load the family + matching recipients once signed in.
  useEffect(() => {
    if (!user) return;
    let active = true;
    getFamilyProfile(user.id).then(async (f) => {
      if (!active) return;
      setFamily(f ?? null);
      if (f) {
        setFamilyName(f.name);
        setFamilyAddress(f.address);
        try { const list = await getCareRecipients(f.id); if (active) setRecipients(list); } catch { /* listed below */ }
      } else {
        const pending = getPendingRequest();
        if (pending?.address) setFamilyAddress(pending.address);
      }
    }).catch(() => { if (active) setFamily(null); });
    return () => { active = false; };
  }, [user]);

  // Fetch the server-authoritative quote for the review step.
  useEffect(() => {
    if (step !== 4 || quote) return;
    let active = true;
    getQuote(service.type, duration).then((q) => { if (active) setQuote(q); }).catch(() => { if (active) setError("We couldn't load the visit price. Check your connection and try again."); });
    return () => { active = false; };
  }, [step, service.type, duration, quote]);

  // Coverage probe — as soon as a location is pinned we tell the family
  // whether service reaches it. During the building phase the server answers
  // "available" everywhere; a failed probe stays advisory (fail-open), the
  // real match still happens server-side at request creation.
  useEffect(() => {
    if (!coords) return;
    let active = true;
    queueMicrotask(() => { if (active) setCoverageLoading(true); });
    checkCoverage(coords.latitude, coords.longitude)
      .then((result) => { if (active) { setCoverage(result); setCoverageLoading(false); } })
      .catch(() => { if (active) { setCoverage(null); setCoverageLoading(false); } });
    return () => { active = false; };
  }, [coords]);

  // Entered clock time is India time in backend mode (the service operates
  // in IST); the demo runs on the device's local clock.
  const scheduledAt = useMemo(() => (date && time ? (backendEnabled ? new Date(`${date}T${time}+05:30`) : new Date(`${date}T${time}`)).toISOString() : ""), [date, time]);
  const matchingRecipients = recipients.filter((r) => r.type === service.recipientType);
  const today = new Date().toISOString().slice(0, 10);
  const maxDate = new Date(+new Date() + 180 * 86400000).toISOString().slice(0, 10);

  if (blocked) return <LoadError error={blocked} actionLabel="Go to Admin dashboard" actionHref="/admin" />;

  function continueFromVisit() {
    if (!coords || !address.trim() || !scheduledAt || coverageLoading || coverage?.available === false) return;
    const pending = setPendingRequest({ service: service.type, scheduledDate: date, scheduledTime: time, durationHours: duration, address: address.trim(), latitude: coords.latitude, longitude: coords.longitude });
    setStep(user ? (pending.careRecipientId ? 4 : 3) : 2);
  }

  function pickRecipient(recipient: CareRecipient) {
    setPendingRequest({ careRecipientId: recipient.id });
    setStep(4);
  }

  async function submitRecipient(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !recipientName.trim()) return;
    setSubmitting(true); setError("");
    try {
      let saved = family;
      if (!saved) {
        if (!familyName.trim() || !familyAddress.trim() || !coords) { setError("Add your name and address to continue."); return; }
        saved = await saveFamilyProfile(user.id, { name: familyName.trim(), address: familyAddress.trim(), latitude: coords.latitude, longitude: coords.longitude });
        setFamily(saved);
        const referral = getPendingReferral();
        if (referral) {
          const referrerFamilyId = await findFamilyIdByReferralCode(get<FamilyProfile[]>("families", []).map((f) => f.id), referral.code);
          if (referrerFamilyId) await recordReferral(referrerFamilyId, saved.id);
          clearPendingReferral();
        }
      }
      if (service.recipientType === "elder") {
        const recipient = await addElderRecipient(saved.id, { name: recipientName.trim(), notes: recipientNotes.trim() || undefined });
        setRecipients((prev) => [...prev, recipient]);
        pickRecipient(recipient);
      } else {
        // Child PII rides in session state, never the URL — the standalone
        // consent step adds the recipient, then returns here.
        setPendingChildRecipient({ familyId: saved.id, name: recipientName.trim(), notes: recipientNotes.trim() });
        router.push(`/request/${slug}/consent`);
      }
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "We couldn't save those details. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRequest() {
    if (!user || !coords || !scheduledAt) return;
    const pending = getPendingRequest();
    if (!pending?.careRecipientId) { setError("Choose who the visit is for before sending."); return; }
    setSubmitting(true); setError("");
    try {
      // No requestKey is sent — the server derives an idempotency key from
      // recipient+slot, so a retried submit can never duplicate the request.
      const request = await createServiceRequest({
        familyId: (family ?? (await getFamilyProfile(user.id)))!.id,
        careRecipientId: pending.careRecipientId,
        service: service.type,
        address: address.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        scheduledAt,
        durationHours: duration,
      });
      clearPendingRequest();
      router.push(`/family/requests/${request.id}`);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "We couldn't send this request. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  const chosenRecipient = matchingRecipients.find((r) => r.id === getPendingRequest()?.careRecipientId)
    ?? recipients.find((r) => r.id === getPendingRequest()?.careRecipientId);

  return (
    <OnboardingFrame
      steps={STEPS}
      step={step}
      title={`Request ${service.title.toLowerCase()}.`}
      description="Tell us the visit — EverKin offers it to verified caretakers nearby and the first acceptance confirms your booking."
      image={service.image}
    >
      {step === 1 && (
        <div className="flex flex-col gap-5">
          <h1 className="text-xl font-semibold text-text-primary">When and where should {service.title.toLowerCase()} happen?</h1>
          <LocationPicker value={coords} address={address} onChange={(c) => { setCoords(c); setCoverage(null); setCoverageLoading(false); }} onAddressConfirmed={setAddress} />
          {coverageLoading && <p className="text-sm text-text-secondary" role="status">Checking whether {service.title.toLowerCase()} reaches this location…</p>}
          {coverage?.available === true && (
            <p className="rounded-md bg-accent-tint px-4 py-3 text-sm font-medium text-accent-text" role="status">
              Good news — {service.title.toLowerCase()} is available at this location{coverage.area ? ` (${coverage.area})` : ""}.
            </p>
          )}
          {coverage?.available === false && (
            <p className="rounded-md bg-danger/10 px-4 py-3 text-sm font-medium text-danger" role="alert">
              {service.title} isn&apos;t available at this location yet. Try a different address — or check back soon as we open new areas.
            </p>
          )}
          <TextAreaField label="Visit address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Flat, floor and street — caretakers see only the general area until a booking is confirmed" />
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1 text-sm text-text-secondary">
              Date
              <input type="date" min={today} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} className="min-h-tap rounded-md border border-border bg-surface px-4 text-base text-text-primary" />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm text-text-secondary">
              Start time
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="min-h-tap rounded-md border border-border bg-surface px-4 text-base text-text-primary" />
            </label>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-text-primary">Visit length</p>
            <div className="flex flex-wrap gap-2">
              {service.durations.map((hours) => (
                <button
                  key={hours}
                  type="button"
                  onClick={() => setDuration(hours)}
                  aria-pressed={duration === hours}
                  className={`min-h-tap rounded-full border px-4 text-sm font-medium transition-colors ${duration === hours ? "border-accent bg-accent-tint text-accent-text" : "border-border text-text-secondary"}`}
                >
                  {hours} hour{hours === 1 ? "" : "s"}
                </button>
              ))}
            </div>
          </div>
          <Button onClick={continueFromVisit} disabled={!coords || !address.trim() || !date || coverageLoading || coverage?.available === false} fullWidth>
            Continue
          </Button>
          <p className="text-center text-xs text-text-secondary">You&apos;ll review the price before anything is sent — nothing is booked yet.</p>
        </div>
      )}

      {step === 2 && (
        backendEnabled ? (
          <BackendSignIn next={`/request/${slug}?step=recipient`} defaultRole="family" />
        ) : (
          <div className="flex flex-col gap-4">
            <h1 className="text-xl font-semibold text-text-primary">Your account</h1>
            <p className="text-sm text-text-secondary">Demo mode signs you in as a family automatically.</p>
          </div>
        )
      )}

      {step === 3 && (
        <div className="flex flex-col gap-5">
          <h1 className="text-xl font-semibold text-text-primary">Who is this visit for?</h1>
          {matchingRecipients.length > 0 && (
            <div className="flex flex-col gap-2">
              {matchingRecipients.map((r) => (
                <Button key={r.id} variant="secondary" onClick={() => pickRecipient(r)} fullWidth>
                  Booking for {r.name} again? Yes, use this profile
                </Button>
              ))}
              <p className="text-center text-xs text-text-secondary">or add someone new below</p>
            </div>
          )}
          <form onSubmit={submitRecipient} className="flex flex-col gap-4">
            {family === null && (
              <>
                <TextField label="Your name" value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder="Priya Sharma" />
                <TextAreaField label="Your home address" value={familyAddress} onChange={(e) => setFamilyAddress(e.target.value)} placeholder="Flat 4B, Green Park" />
              </>
            )}
            <TextField label={service.recipientType === "child" ? "Child's name" : "Their name"} value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder={service.recipientType === "child" ? "Child's name" : "e.g. Dadi"} />
            <TextAreaField label="Notes (optional)" value={recipientNotes} onChange={(e) => setRecipientNotes(e.target.value)} placeholder="Anything the caretaker should know" />
            {service.recipientType === "child" && <p className="text-xs leading-sm text-text-secondary">You&apos;ll confirm guardian consent on the next step.</p>}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button type="submit" disabled={submitting || !recipientName.trim() || (family === null && (!familyName.trim() || !familyAddress.trim()))} fullWidth>
              Continue
            </Button>
            <Button type="button" variant="ghost" onClick={() => setStep(1)}>Back to visit details</Button>
          </form>
        </div>
      )}

      {step === 4 && (
        <div className="flex flex-col gap-5">
          <h1 className="text-xl font-semibold text-text-primary">Review your request</h1>
          <Card className="flex flex-col gap-2">
            <p className="text-base font-semibold text-text-primary">{service.title}</p>
            <p className="text-sm text-text-secondary">
              {new Date(scheduledAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {duration} hour{duration === 1 ? "" : "s"}
            </p>
            <p className="break-words text-sm text-text-secondary">{address}</p>
            <p className="text-sm text-text-secondary">For {chosenRecipient?.name ?? "your care recipient"}</p>
          </Card>
          <Card className="flex items-center justify-between">
            <p className="text-sm text-text-secondary">Visit total</p>
            {quote ? (
              <p className="price text-lg font-semibold text-text-primary">₹{(quote.amount_paise / 100).toFixed(0)}</p>
            ) : (
              <p role="status" className="text-sm text-text-secondary">Loading price…</p>
            )}
          </Card>
          <p className="text-xs leading-sm text-text-secondary">
            {quote?.development ? "Development pricing. " : ""}Sending creates no charge — your booking is confirmed only when a verified caretaker within 10 km accepts.
          </p>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button onClick={submitRequest} disabled={submitting || !quote || !chosenRecipient && !getPendingRequest()?.careRecipientId} fullWidth>
            {submitting ? "Sending…" : "Send request to nearby caretakers"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep(3)}>Back to care recipient</Button>
        </div>
      )}
    </OnboardingFrame>
  );
}

function RequestPageInner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const searchParams = useSearchParams();
  const stepParam = searchParams.get("step");
  const initialStep: Step = stepParam === "review" ? 4 : stepParam === "recipient" ? 3 : 1;
  if (!getService(slug)) notFound();
  // Keyed on the target step — query-param navigations (post-sign-in and
  // post-consent returns) remount the flow so the step state can't go stale.
  return <RequestFlow key={initialStep} slug={slug} initialStep={initialStep} />;
}

export default function RequestPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense>
      <RequestPageInner params={params} />
    </Suspense>
  );
}
