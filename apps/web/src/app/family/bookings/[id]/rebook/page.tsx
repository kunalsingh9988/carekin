"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { getBooking } from "@/lib/storage/repositories/bookings";
import { getProvider } from "@/lib/storage/repositories/providers";
import { getCareRecipient, getFamilyProfile } from "@/lib/storage/repositories/families";
import { setPendingRequest } from "@/lib/storage/session";
import { getServiceByType } from "@/lib/services";
import type { Booking, CareRecipient, Provider } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

// Rebooking starts a NEW service request — service and care recipient are
// prefilled; the family still confirms the address, time and quote, and a
// fresh caretaker acceptance is required (the same person isn't guaranteed).
export default function RebookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const user = useRequireRole("family");
  const router = useRouter();

  const [original, setOriginal] = useState<Booking | null | undefined>(undefined);
  const [provider, setProvider] = useState<Provider | null | undefined>(undefined);
  const [recipient, setRecipient] = useState<CareRecipient | null>(null);

  useEffect(() => {
    if (!user) return;
    getBooking(id).then(async (b) => {
      if (b) {
        const family = await getFamilyProfile(user.id);
        if (!family || b.family_id !== family.id) {
          router.replace("/family/bookings");
          return;
        }
        setOriginal(b);
        if (b.provider_id) getProvider(b.provider_id).then(setProvider).catch(() => setProvider(null));
        else setProvider(null);
        getCareRecipient(b.care_recipient_id).then(setRecipient).catch(() => {});
      } else {
        setOriginal(null);
      }
    }).catch(() => router.replace("/family/bookings"));
  }, [id, user, router]);

  // No assigned caretaker on this booking — nothing to derive a service
  // from; send the family to the catalogue instead.
  useEffect(() => {
    if (original && recipient && provider === null) router.replace("/services");
  }, [original, recipient, provider, router]);

  if (!user || !original || !recipient) return null;
  if (!provider) return null;

  const service = getServiceByType(provider.type);

  function beginRebook() {
    setPendingRequest({ service: service.type, careRecipientId: recipient!.id });
    router.push(`/request/${service.slug}?step=recipient`);
  }

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold text-text-primary">Book {service.title.toLowerCase()} again for {recipient.name}?</h1>

      <Card className="flex flex-col gap-2 text-sm">
        <Row label="Service" value={service.title} />
        <Row label="For" value={recipient.name} />
        <Row label="Last visit" value={new Date(original.scheduled_at).toLocaleDateString()} />
      </Card>

      <p className="text-sm leading-sm text-text-secondary">
        Confirm a new visit address, time and quote on the next step. EverKin offers the request to eligible
        caretakers within 10 km — your previous caretaker may be offered it too if they qualify.
      </p>

      <Button onClick={beginRebook} fullWidth>
        Request {service.title.toLowerCase()} again <ArrowRight className="h-4 w-4" />
      </Button>

      <Link href="/services" className="text-center text-sm text-text-secondary underline">
        Choose a different service
      </Link>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-text-secondary">{label}</span>
      <span className="font-medium text-text-primary">{value}</span>
    </div>
  );
}
