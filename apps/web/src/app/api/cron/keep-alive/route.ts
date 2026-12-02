import { NextResponse } from "next/server";

// Vercel Cron (daily) → pings Supabase so the free-tier project does not
// auto-pause after ~7 days of inactivity. Optionally protected by CRON_SECRET.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, reason: "Supabase not configured" }, { status: 200 });

  try {
    // A real RPC round-trip — PostgREST gateway hits the DB, which is what
    // Supabase counts as activity. providers.listApprovedProviders is the
    // cheapest public, read-only op we have.
    const res = await fetch(`${url}/rest/v1/rpc/carekin_api`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        operation: "providers.listApprovedProviders",
        args: [{ type: "caregiver", latitude: 12.9, longitude: 77.5, radiusKm: 1 }],
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    return NextResponse.json({ ok: res.ok, upstream: res.status });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "unreachable" }, { status: 200 });
  }
}
