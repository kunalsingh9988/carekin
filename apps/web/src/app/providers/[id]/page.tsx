"use client";

import { use, useEffect, useState } from "react";
import { redirect } from "next/navigation";
import { isDevelopmentProviderId } from "@/lib/development-providers";
import { backendEnabled } from "@/lib/backend/config";
import { getCurrentUser, refreshCurrentUser } from "@/lib/auth";
import { getMyProvider } from "@/lib/storage/repositories/providers";
import { ProviderSelfView } from "@/components/providers/ProviderSelfView";

// Provider profiles are no longer family-facing discovery — an old public
// link lands on the service catalogue. The one workflow preserved is the
// caretaker's own self-view (profile editing links here).
export default function ProviderProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (isDevelopmentProviderId(id)) redirect(`/demo-providers/${id}`);
  const [allowed, setAllowed] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let active = true;
    (backendEnabled ? refreshCurrentUser() : Promise.resolve(getCurrentUser())).then(async (user) => {
      if (!active) return;
      if (!user || user.role === "family") { setAllowed(false); return; }
      if (user.role === "admin") { setAllowed(true); return; }
      const mine = await getMyProvider(user.id).catch(() => null);
      if (active) setAllowed(mine?.id === id);
    });
    return () => { active = false; };
  }, [id]);

  if (allowed === false) redirect("/services");
  if (allowed === undefined) return null;
  return <ProviderSelfView id={id} />;
}
