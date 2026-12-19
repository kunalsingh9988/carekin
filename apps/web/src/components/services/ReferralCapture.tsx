"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { setPendingReferral } from "@/lib/storage/session";

// Shared referral links land on /services?ref=… — capture the code into
// session state so it survives the request → sign-in → profile journey.
export function ReferralCapture() {
  const searchParams = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) setPendingReferral(ref);
  }, [searchParams]);

  return null;
}
