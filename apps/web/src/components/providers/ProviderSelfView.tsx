"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import { getProviderPublic, type GuestSafeProvider } from "@/lib/storage/repositories/providers";
import { getReviewsForProvider } from "@/lib/storage/repositories/reviews";
import type { Review } from "@/lib/storage/types";
import { Card } from "@/components/ui/Card";
import { ProviderAvatar } from "@/components/ui/ProviderAvatar";
import { VerificationTrail } from "@/components/verification/VerificationTrail";

// The caretaker-facing view of their own public profile (self-management
// workflow) — families no longer reach this; they see the assigned
// caretaker inside a confirmed booking instead.
export function ProviderSelfView({ id }: { id: string }) {
  const [provider, setProvider] = useState<GuestSafeProvider | null | undefined>(undefined);
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    getProviderPublic(id).then((p) => {
      setProvider(p);
      if (p) getReviewsForProvider(p.id).then(setReviews).catch(() => setReviews([]));
    }).catch(() => setProvider(null));
  }, [id]);

  if (provider === null) notFound();
  if (provider === undefined) return null;

  const avgRating = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : null;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/provider" className="inline-flex min-h-tap items-center gap-2 self-start text-sm font-semibold text-accent-text">
        <ArrowLeft className="h-4 w-4" /> Dashboard
      </Link>
      <div className="flex items-center gap-4">
        <ProviderAvatar name={provider.name} size="lg" />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-text-secondary">{provider.type === "caregiver" ? "Elder caregiver" : "Babysitter"}</p>
          <h1 className="text-4xl font-bold leading-4xl text-text-primary">{provider.name}</h1>
          {avgRating !== null ? (
            <p className="rating mt-1 flex items-center gap-1 text-sm font-medium text-verified">
              <Star className="h-4 w-4 fill-verified" />
              {avgRating.toFixed(1)} · {reviews.length} visit{reviews.length === 1 ? "" : "s"}
            </p>
          ) : (
            <p className="mt-1 text-sm text-text-secondary">New to EverKin</p>
          )}
        </div>
      </div>
      {provider.bio && <p className="text-base leading-base text-text-primary">{provider.bio}</p>}
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold text-text-primary">Verification</h2>
        <VerificationTrail status={provider.verification_status} size="full" />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-text-primary">Visit reviews</h2>
        {reviews.length === 0 && <p className="text-sm leading-sm text-text-secondary">No visit reviews yet. Families can review after a completed booking.</p>}
        {reviews.map((r) => (
          <div key={r.id} className="flex flex-col gap-1 border-t border-border pt-3 first:border-0 first:pt-0">
            <div className="flex items-center gap-1 text-verified">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className={`h-3.5 w-3.5 ${i < r.rating ? "fill-verified" : "fill-border"}`} />
              ))}
            </div>
            {r.comment && <p className="text-sm leading-sm text-text-secondary">{r.comment}</p>}
          </div>
        ))}
      </Card>
      <p className="text-sm leading-sm text-text-secondary">
        This is how your profile appears inside a confirmed booking.{" "}
        <Link href="/provider/settings" className="font-semibold text-accent-text underline underline-offset-4">Edit your public profile</Link>
      </p>
    </main>
  );
}
