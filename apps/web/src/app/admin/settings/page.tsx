"use client";

import { useCallback, useState } from "react";
import { Settings } from "lucide-react";
import { useRequireRole } from "@/lib/hooks/useRequireRole";
import { useResource } from "@/lib/hooks/useResource";
import { listSettings, updateSetting } from "@/lib/storage/repositories/admin";
import { EDITABLE_SETTINGS } from "@/lib/storage/settings";
import { PageShell, Notice } from "@/components/workspace/PageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

// Platform knobs that used to be SQL-only. The allowlist + validation live
// in lib/storage/settings.ts and are enforced again server-side.
export default function AdminSettingsPage() {
  const user = useRequireRole("admin");
  const loader = useCallback(async () => (user ? listSettings() : null), [user]);
  const { data, error, reload } = useResource(loader);

  // Drafts hold only user edits; untouched fields fall back to loaded values.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("");
  const [actionError, setActionError] = useState("");
  const loaded = Object.fromEntries((data ?? []).map((s) => [s.key, s.value]));
  const valueOf = (key: string) => drafts[key] ?? loaded[key] ?? "";

  async function save(key: string) {
    if (busy) return;
    setBusy(key);
    setActionError("");
    setSaved("");
    try {
      await updateSetting(key, valueOf(key));
      setSaved(key);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Unable to save this setting.");
    } finally {
      setBusy("");
    }
  }

  const readonly = (data ?? []).filter((s) => !EDITABLE_SETTINGS.some((e) => e.key === s.key));

  return (
    <PageShell title="Platform settings" description="Live pricing, matching and coverage knobs. Changes apply to new requests immediately." back={{ href: "/admin", label: "Operations dashboard" }}>
      {(error || actionError) && <Notice error>{error || actionError}</Notice>}
      {!data ? (
        <Notice>Loading settings…</Notice>
      ) : (
        <div className="flex flex-col gap-4">
          {EDITABLE_SETTINGS.map((setting) => (
            <Card key={setting.key}>
              <div className="flex flex-col gap-2">
                <label htmlFor={`setting-${setting.key}`} className="text-sm font-semibold text-text-primary">{setting.label}</label>
                <p className="text-xs text-text-secondary">{setting.help}</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {setting.kind === "boolean" ? (
                    <select
                      id={`setting-${setting.key}`}
                      value={valueOf(setting.key) || "true"}
                      onChange={(e) => setDrafts((d) => ({ ...d, [setting.key]: e.target.value }))}
                      className="min-h-tap flex-1 rounded-md border border-border bg-surface px-4 text-base text-text-primary"
                    >
                      <option value="true">true — every location is covered (building phase)</option>
                      <option value="false">false — only configured coverage areas</option>
                    </select>
                  ) : setting.kind === "json" ? (
                    <textarea
                      id={`setting-${setting.key}`}
                      rows={4}
                      value={valueOf(setting.key)}
                      onChange={(e) => setDrafts((d) => ({ ...d, [setting.key]: e.target.value }))}
                      className="w-full flex-1 rounded-md border border-border bg-surface px-4 py-3 font-mono text-sm text-text-primary"
                    />
                  ) : (
                    <input
                      id={`setting-${setting.key}`}
                      inputMode="numeric"
                      value={valueOf(setting.key)}
                      onChange={(e) => setDrafts((d) => ({ ...d, [setting.key]: e.target.value }))}
                      className="min-h-tap flex-1 rounded-md border border-border bg-surface px-4 text-base text-text-primary"
                    />
                  )}
                  <Button onClick={() => save(setting.key)} disabled={busy === setting.key} className="sm:w-32">
                    {busy === setting.key ? "Saving…" : saved === setting.key ? "Saved ✓" : "Save"}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
          {readonly.length > 0 && (
            <Card>
              <h2 className="text-sm font-semibold text-text-secondary">Read-only configuration</h2>
              <ul className="mt-2 divide-y divide-border">
                {readonly.map((s) => (
                  <li key={s.key} className="flex items-start justify-between gap-4 py-2 text-sm">
                    <span className="font-mono text-xs text-text-secondary">{s.key}</span>
                    <span className="max-w-[60%] break-all text-right font-mono text-xs text-text-primary">{s.value}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
      <Notice>
        <Settings className="mr-1 inline h-3.5 w-3.5" /> Changing the hourly rate or commission only affects new requests — existing quotes and bookings keep their locked amounts.
      </Notice>
    </PageShell>
  );
}
