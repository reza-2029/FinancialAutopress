import { authorizeCron } from "@/lib/cron-auth";
import { FRED_SERIES, fetchSeries } from "@/lib/triggers/fred";
import { pruneIntradayObservations } from "@/lib/triggers/prune";
import { recomputeSigma } from "@/lib/triggers/sigma";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RETENTION_DAYS = 90;

/** Daily housekeeping: sigma recompute, FRED levels, prune. One cron entry. */
export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  const sb = serviceClient();
  const startedAt = new Date();

  const { data: runRow } = await sb
    .from("trigger_runs")
    .insert({ job: "nightly", started_at: startedAt.toISOString() })
    .select("id")
    .single();
  const runId = (runRow as { id: number } | null)?.id;

  const summary: Record<string, unknown> = {};
  const errors: string[] = [];

  // 1. Sigma, from daily closes only.
  try {
    const updates = await recomputeSigma(sb, startedAt);
    summary.sigma = {
      applied: updates.filter((u) => u.applied).length,
      skipped: updates.filter((u) => !u.applied).length,
      detail: updates,
    };
  } catch (err) {
    errors.push(`sigma: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. FRED levels. Optional — skipped cleanly when no key is configured.
  if (process.env.FRED_API_KEY) {
    const pulled: Record<string, number | string> = {};
    for (const series of FRED_SERIES) {
      try {
        const readings = await fetchSeries(series.id, 5);
        if (readings.length === 0) {
          pulled[series.id] = "no observations";
          continue;
        }
        const { error } = await sb.from("macro_readings").upsert(
          readings.map((r) => ({
            series_id: r.seriesId,
            observed_on: r.observedOn,
            value: r.value,
          })),
          { onConflict: "series_id,observed_on" },
        );
        pulled[series.id] = error ? `error: ${error.message}` : readings[0].value;
      } catch (err) {
        pulled[series.id] = `error: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    summary.fred = pulled;
  } else {
    summary.fred = "skipped — FRED_API_KEY not set";
  }

  // 3a. Collapse past sessions to one observation per symbol. Runs AFTER the
  //     sigma recompute so that pass still sees whatever was there.
  try {
    summary.pruneIntraday = await pruneIntradayObservations(sb, startedAt);
  } catch (err) {
    errors.push(`pruneIntraday: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 3b. Drop anything past the retention window.
  try {
    const cutoff = new Date(startedAt.getTime() - RETENTION_DAYS * 86_400_000);
    const { error } = await sb
      .from("observations")
      .delete()
      .lt("ts", cutoff.toISOString());
    summary.pruneOld = error ? `error: ${error.message}` : `older than ${RETENTION_DAYS}d removed`;
  } catch (err) {
    errors.push(`pruneOld: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (runId) {
    await sb
      .from("trigger_runs")
      .update({
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - startedAt.getTime(),
        error: errors.length ? errors.join("; ").slice(0, 2000) : null,
      })
      .eq("id", runId);
  }

  return Response.json({ ok: errors.length === 0, summary, errors });
}
