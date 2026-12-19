import Image from "next/image";

/** One lockup across public, onboarding and signed-in surfaces.
 * Primary (forest wordmark) on light surfaces; reverse (white + yellow
 * dot) on dark — swapped by the [data-theme] rules in globals.css. */
export function BrandLogo({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  const sizes = "(max-width: 359px) 96px, (max-width: 639px) 128px, 144px";
  const cls = `brand-logo h-auto w-24 shrink-0 min-[360px]:w-32 sm:w-36 ${className}`;
  return (
    <>
      <Image src="/images/brand/everkin-logo.png" alt="EverKin" width={2400} height={615} sizes={sizes} priority={priority} className={`brand-logo-light ${cls}`} />
      <Image src="/images/brand/everkin-logo-reverse.png" alt="" width={2400} height={615} sizes={sizes} priority={priority} className={`brand-logo-dark ${cls}`} aria-hidden />
    </>
  );
}
