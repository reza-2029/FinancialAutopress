import type { SupabaseClient } from "@supabase/supabase-js";
import { etDate } from "./market-hours";

/** Sample standard deviation. Needs at least two points. */
export function stdev(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const variance =
    xs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance);
}

/** Below this many sessions we keep the hand-seeded value instead. */
export const MIN_SESSIONS_FOR_SIGMA = 10;

export interface SigmaUpdate {
  symbol: string;
  sessions: number;
  sigma: number | null;
  applied: boolean;
  reason?: string;
}

/**
 * Recompute sigma_20d_pct from DAILY closes — one observation per symbol per ET
 * session, never the intraday rows. Computing it over hourly samples measures
 * intraday noise, comes out far too small, and then every 1% wobble scores as a
 * 3-sigma event and the paper publishes constantly.
 *
 * During a hackathon this will mostly decline to update, because 10 sessions of
 * history takes two weeks to accumulate. That is correct behaviour: the
 * hand-seeded values in scripts/seed-watchlist.ts are what you actually run on.
 */
export async function recomputeSigma(
  sb: SupabaseClient,
  now: Date = new Date(),
): Promise<SigmaUpdate[]> {
  const since = new Date(now.getTime() - 35 * 86_400_000).toISOString();

  const { data, error } = await sb
    .from("observations")
    .select("symbol, ts, percent_change")
    .gte("ts", since)
    .order("ts", { ascending: false });

  if (error) throw new Error(`observations query: ${error.message}`);

  const rows = (data ?? []) as { symbol: string; ts: string; percent_change: number }[];

  // symbol -> ET date -> that session's close-to-close move
  const daily = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const date = etDate(new Date(r.ts));
    let perDate = daily.get(r.symbol);
    if (!perDate) {
      perDate = new Map();
      daily.set(r.symbol, perDate);
    }
    if (!perDate.has(date)) perDate.set(date, Number(r.percent_change));
  }

  const updates: SigmaUpdate[] = [];

  for (const [symbol, perDate] of daily) {
    const changes = [...perDate.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .slice(0, 20)
      .map(([, v]) => v);

    const sigma = stdev(changes);

    if (changes.length < MIN_SESSIONS_FOR_SIGMA || sigma === null || sigma <= 0) {
      updates.push({
        symbol,
        sessions: changes.length,
        sigma,
        applied: false,
        reason: `only ${changes.length} sessions; keeping seeded value`,
      });
      continue;
    }

    const rounded = Math.round(sigma * 100) / 100;
    const { error: upErr } = await sb
      .from("watchlist")
      .update({ sigma_20d_pct: rounded })
      .eq("symbol", symbol);

    updates.push({
      symbol,
      sessions: changes.length,
      sigma: rounded,
      applied: !upErr,
      reason: upErr?.message,
    });
  }

  return updates;
}
