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
    const res = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    return NextResponse.json({ ok: res.ok || res.status === 401 || res.status === 404, upstream: res.status });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "unreachable" }, { status: 200 });
  }
}
