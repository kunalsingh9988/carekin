"use client";

import { Button, LinkButton } from "@/components/ui/Button";
import { Notice } from "@/components/workspace/PageShell";

// Shared failure surface for client-side data loads: a rejected repo call
// (offline, expired session, backend error) must never leave a page stuck
// on its loading sentinel — show the reason and a way to retry.
export function LoadError({
  error,
  actionHref,
  actionLabel,
}: {
  error: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-6 py-8">
      <Notice error>{error}</Notice>
      {actionHref && actionLabel ? (
        <LinkButton href={actionHref} variant="secondary">{actionLabel}</LinkButton>
      ) : (
        <Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
      )}
    </main>
  );
}
