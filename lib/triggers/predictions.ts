import type { SupabaseClient } from "@supabase/supabase-js";
import type { TriggerContext } from "./context";
import { evaluate, type EvaluateResult } from "./pipeline";
import { fetchCuratedMarkets, tierForVolume } from "./polymarket";
import type { WatchlistEntry } from "./types";

export interface PredictionSweepResult {
  scanned: number;
  curated: number;
  evaluated: number;
  fired: { symbol: string; question: string; score: number; eventId: string }[];
  error?: string;
}

/**
 * One sweep of prediction markets.
 *
 * Markets are DISCOVERED each poll rather than configured, because they are
 * ephemeral — the December Fed market resolves and vanishes, a January one
 * appears, and a hand-maintained list of ids would rot within a week. Each
 * discovered market is upserted into `watchlist` so it satisfies the foreign
 * key on `observations` and then flows through the ordinary pipeline.
 */
export async function sweepPredictionMarkets(
  sb: SupabaseClient,
  ctx: TriggerContext,
  now: Date = new Date(),
  opts: { bypassMarketHours?: boolean } = {},
): Promise<PredictionSweepResult> {
  const { markets, scanned, error } = await fetchCuratedMarkets();
  if (error) return { scanned, curated: 0, evaluated: 0, fired: [], error };
  if (markets.length === 0) return { scanned, curated: 0, evaluated: 0, fired: [] };

  // Register them so observations can reference them. sigma_20d_pct is required
  // by the schema but unused for this class — log-odds needs no volatility.
  const rows = markets.map((m) => ({
    symbol: m.symbol,
    name: m.question.slice(0, 180),
    sector: null as string | null,
    asset_class: "prediction",
    tier: tierForVolume(m.volumeUsd),
    sigma_20d_pct: 1.0,
    active: true,
  }));

  const { error: upsertErr } = await sb
    .from("watchlist")
    .upsert(rows, { onConflict: "symbol" });
  if (upsertErr) {
    return { scanned, curated: markets.length, evaluated: 0, fired: [], error: `watchlist upsert: ${upsertErr.message}` };
  }

  const fired: PredictionSweepResult["fired"] = [];
  let evaluated = 0;

  // Biggest belief shift first, so the daily cap keeps the best story.
  const ordered = [...markets].sort((a, b) => {
    const pa = ctx.lastPriceFor(a.symbol);
    const pb = ctx.lastPriceFor(b.symbol);
    const da = pa === null ? 0 : Math.abs(a.probability - pa);
    const db = pb === null ? 0 : Math.abs(b.probability - pb);
    return db - da;
  });

  for (const m of ordered) {
    const previous = ctx.lastPriceFor(m.symbol);

    const w: WatchlistEntry = {
      symbol: m.symbol,
      name: m.question.slice(0, 180),
      sector: null,
      assetClass: "prediction",
      tier: tierForVolume(m.volumeUsd),
      sigma20dPct: 1.0,
    };

    const result: EvaluateResult = await evaluate(
      sb,
      {
        symbol: m.symbol,
        ts: now,
        price: m.probability,
        // Percentage points, for readability in the tables and the article.
        // The SCORE uses the log-odds shift derived from previousValue.
        percentChange: previous === null ? 0 : m.probability - previous,
        prevClose: previous,
        previousValue: previous,
        source: "polymarket",
      },
      w,
      ctx,
      { now, bypassMarketHours: opts.bypassMarketHours ?? true },
    );

    evaluated += 1;
    if (result.eventId) {
      fired.push({
        symbol: m.symbol,
        question: m.question,
        score: result.scored.score,
        eventId: result.eventId,
      });
    }
  }

  return { scanned, curated: markets.length, evaluated, fired };
}
