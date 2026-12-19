"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { backendEnabled } from "@/lib/backend/config";
import { getCurrentUser, refreshCurrentUser } from "@/lib/auth";
import { addChildRecipientWithConsent, getFamilyProfileById } from "@/lib/storage/repositories/families";
import { getPendingChildRecipient, clearPendingChildRecipient, setPendingRequest, type PendingChildRecipient } from "@/lib/storage/session";
import { Card } from "@/components/ui/Card";
import type { CurrentUser } from "@/lib/storage/types";

// Guardian consent, minors only — identical discipline to the booking
// funnel's consent step: standalone page, no persuasive styling, child PII
// arrives through session state rather than the URL.
export default function RequestConsentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [pending, setPending] = useState<PendingChildRecipient | null | undefined>(undefined);
  const [guardianName, setGuardianName] = useState("");
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = getPendingChildRecipient();
    Promise.resolve().then(() => setPending(value));
    if (value) {
      getFamilyProfileById(value.familyId).then((f) => setGuardianName(f?.name ?? "")).catch(() => {});
    }
    if (backendEnabled) void refreshCurrentUser().then(setUser).catch(() => setUser(null));
    else queueMicrotask(() => setUser(getCurrentUser()));
  }, []);

  useEffect(() => {
    if (pending === null) router.replace(`/request/${slug}`);
  }, [pending, slug, router]);

  if (!pending) return null;
  const childName = pending.name || "this child";

  async function handleContinue() {
    if (!user || !pending) return;
    setSubmitting(true); setError("");
    try {
      const recipient = await addChildRecipientWithConsent(
        pending.familyId,
        { name: pending.name, notes: pending.notes || undefined },
        { consentedBy: user.id, method: "in_app_checkbox", consentedByName: guardianName || user.phone },
      );
      clearPendingChildRecipient();
      setPendingRequest({ careRecipientId: recipient.id });
      router.push(`/request/${slug}?step=review`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't record consent. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <h1 className="text-xl font-semibold text-text-primary">
          As {childName}&apos;s parent or guardian, please confirm your consent.
        </h1>
      </div>

      <Card className="flex flex-col gap-4">
        <p className="text-sm text-text-primary">
          EverKin will use {childName}&apos;s name, age, and care notes only to arrange and manage this booking. You
          can withdraw this consent at any time from your account settings.
        </p>
        <label className="flex items-start gap-2 text-sm text-text-primary">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 h-4 w-4" />I
          confirm I am {childName}&apos;s parent or legal guardian and I consent to this.
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button
          onClick={handleContinue}
          disabled={!checked || submitting}
          className="min-h-tap rounded-md bg-accent text-base font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          {submitting ? "Saving…" : "I consent — continue"}
        </button>
      </Card>
    </main>
  );
}
