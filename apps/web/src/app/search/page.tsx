"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { setPendingReferral } from "@/lib/storage/session";

// Legacy discovery route — families now browse services, never a provider
// list. Referral capture is preserved so old shared links keep working.
function SearchRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) setPendingReferral(ref);
    router.replace("/services");
  }, [router, searchParams]);

  return null;
}

export default function SearchPage() {
  return (
    <Suspense>
      <SearchRedirect />
    </Suspense>
  );
}
