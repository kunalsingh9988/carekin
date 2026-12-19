import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { SERVICES } from "@/lib/services";
import { ReferralCapture } from "@/components/services/ReferralCapture";

export const metadata: Metadata = {
  title: "Care services | CareKin",
  description: "Request verified home care by service — elder care and babysitting. CareKin matches you with an available caretaker within 10 km.",
};

// Public, guest-accessible: families discover a SERVICE here. Caretaker
// assignment happens after the request — no provider list is ever shown.
export default function ServicesPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8 sm:py-10">
      <Suspense>
        <ReferralCapture />
      </Suspense>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold leading-3xl text-text-primary sm:text-4xl sm:leading-4xl">Find the right care, close to home.</h1>
          <p className="mt-3 text-base leading-base text-text-secondary">
            Choose the service your family needs. Tell us when and where — CareKin offers your request to verified,
            available caretakers within 10 km and confirms the first one who accepts.
          </p>
        </div>
        <Link href="/how-it-works" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-accent-text">
          <ShieldCheck className="h-5 w-5" /> How we verify caretakers
        </Link>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {SERVICES.map((service) => (
          <Link
            key={service.slug}
            href={`/services/${service.slug}`}
            className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface transition-colors hover:border-accent"
            aria-label={`View the ${service.title} service`}
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-surface-secondary">
              <Image
                src={`/images/carekin/brand-v2/${service.image}.webp`}
                alt={`Illustrative care scene: ${service.imageAlt}`}
                fill
                sizes="(max-width: 639px) 100vw, 50vw"
                className="object-cover"
              />
              <span className="absolute bottom-3 right-3 rounded-md bg-ink px-2 py-1 text-xs text-white">Illustrative care scene</span>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-5">
              <h2 className="font-body-latin text-lg font-semibold text-text-primary">{service.title}</h2>
              <p className="line-clamp-2 text-sm leading-sm text-text-secondary">{service.description}</p>
              <span className="mt-auto flex min-h-tap items-center justify-between rounded-md bg-accent-tint px-4 text-sm font-semibold text-accent-text transition-colors group-hover:bg-accent group-hover:text-white">
                Request this service <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>

      <p className="text-sm leading-sm text-text-secondary">
        Looking to provide care instead?{" "}
        <Link href="/provider/apply" className="font-semibold text-accent-text underline underline-offset-4">
          Apply to become a CareKin caretaker
        </Link>
      </p>
    </main>
  );
}
