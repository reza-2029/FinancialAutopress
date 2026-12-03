import { denied } from "@/lib/guard";
import { loadConfig } from "@/lib/triggers/config";
import { etDate, isMarketHours } from "@/lib/triggers/market-hours";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Everything you need to answer "is the trigger layer alive and why did/didn't it fire?" */
export async function GET(req: Request) {
  const no = await denied(req);
  if (no) return no;
  const sb = serviceClient();
  const now = new Date();

  const [lastRun, candidates, events, watchlist] = await Promise.all([
    sb
      .from("trigger_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(5),
    sb
      .from("candidate_events")
      .select("symbol, ts, kind, score, components, percent_change, sigma, fired, suppressed_by, is_simulated")
      .order("ts", { ascending: false })
      .limit(25),
    sb
      .from("events")
      .select("id, created_at, kind, symbol, percent_change, score, status, survey_angle, is_simulated")
      .order("created_at", { ascending: false })
      .limit(10),
    sb.from("watchlist").select("symbol", { count: "exact", head: true }).eq("active", true),
  ]);

  const candidateRows = candidates.data ?? [];
  const suppressionTally: Record<string, number> = {};
  for (const c of candidateRows) {
    const key = (c as { suppressed_by: string | null }).suppressed_by ?? "fired";
    suppressionTally[key] = (suppressionTally[key] ?? 0) + 1;
  }

  return Response.json({
    now: now.toISOString(),
    etDate: etDate(now),
    marketOpen: isMarketHours(now),
    config: loadConfig(),
    watchlistSize: watchlist.count ?? 0,
    recentRuns: lastRun.data ?? [],
    suppressionTally,
    recentCandidates: candidateRows,
    recentEvents: events.data ?? [],
    errors: [lastRun.error, candidates.error, events.error, watchlist.error]
      .filter(Boolean)
      .map((e) => e?.message),
  });
}
