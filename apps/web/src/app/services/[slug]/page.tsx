import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Clock } from "lucide-react";
import { SERVICES, getService } from "@/lib/services";
import { HOURLY_RATE_PAISE } from "@/lib/business";

export function generateStaticParams() {
  return SERVICES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) return {};
  return { title: `${service.title} | CareKin`, description: service.description };
}

// The service detail a family reviews before requesting. Pricing shown here
// is the provisional development rate — the authoritative quote is computed
// by the server at request time.
export default async function ServiceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8 sm:py-10">
      <Link href="/services" className="inline-flex min-h-tap items-center gap-2 self-start text-sm font-semibold text-accent-text">
        <ArrowLeft className="h-4 w-4" /> All services
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-surface-secondary">
            <Image
              src={`/images/carekin/brand-v2/${service.image}.webp`}
              alt={`Illustrative care scene: ${service.imageAlt}`}
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 60vw"
              className="object-cover"
            />
            <span className="absolute bottom-3 right-3 rounded-md bg-ink px-2 py-1 text-xs text-white">Illustrative care scene</span>
          </div>
          <div>
            <h1 className="text-4xl font-bold leading-4xl text-text-primary">{service.title}</h1>
            <p className="mt-3 text-base leading-base text-text-secondary">{service.description}</p>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-text-primary">What&apos;s included</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {service.included.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm leading-sm text-text-primary">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-verified" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-text-primary">Available visit lengths</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {service.durations.map((hours) => (
                <span key={hours} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm text-text-primary">
                  <Clock className="h-3.5 w-3.5 text-text-secondary" /> {hours} hour{hours === 1 ? "" : "s"}
                </span>
              ))}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6 lg:self-start">
          <h2 className="text-2xl font-semibold text-text-primary">How it works</h2>
          <ol className="flex flex-col gap-3 text-sm leading-sm text-text-secondary">
            <li><span className="font-semibold text-text-primary">1. Tell us the visit.</span> Address, date, start time and how long.</li>
            <li><span className="font-semibold text-text-primary">2. We offer it nearby.</span> Verified {service.type === "caregiver" ? "elder caregivers" : "babysitters"} free for the whole visit and within 10 km get your request.</li>
            <li><span className="font-semibold text-text-primary">3. First accept confirms.</span> Your caretaker&apos;s profile unlocks the moment one accepts.</li>
          </ol>
          <div className="border-t border-border pt-5">
            <p className="price text-base font-bold text-text-primary">₹{(HOURLY_RATE_PAISE / 100).toFixed(0)}<span className="text-sm font-normal text-text-secondary"> / hour</span></p>
            <p className="mt-1 text-xs leading-sm text-text-secondary">Development pricing — you&apos;ll review the exact total before your request is sent.</p>
          </div>
        </aside>
      </div>

      <div className="safe-bottom-bar fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 pb-4 pt-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <p className="text-sm text-text-secondary">Verified caretakers · within 10 km</p>
          <Link
            href={`/request/${service.slug}`}
            className="min-h-tap flex flex-1 items-center justify-center gap-2 rounded-md bg-accent text-base font-semibold text-white transition-colors hover:bg-accent-hover sm:flex-none sm:px-8"
          >
            Request this service <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <div aria-hidden className="h-16" />
    </main>
  );
}
