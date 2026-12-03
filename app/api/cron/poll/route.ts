import { authorizeCron } from "@/lib/cron-auth";
import { loadSalienceModel } from "@/lib/learning/store";
import { loadContext } from "@/lib/triggers/context";
import { sweepPredictionMarkets } from "@/lib/triggers/predictions";
import { fetchQuotes } from "@/lib/triggers/finnhub";
import { isMarketHours } from "@/lib/triggers/market-hours";
import { evaluate } from "@/lib/triggers/pipeline";
import { loadWatchlist } from "@/lib/triggers/watchlist";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The hourly tick. pg_cron calls this; see supabase/cron.sql.
 *
 * `?force=1` skips the market-hours gate for manual testing.
 */
export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  const force = new URL(req.url).searchParams.get("force") === "1";
  const now = new Date();

  // Equities only: outside market hours every quote returns the same stale
  // close, so polling them would be pure waste. Prediction markets trade
  // around the clock, so they are swept either way.
  const equitiesOpen = force || isMarketHours(now);

  const sb = serviceClient();
  const startedAt = now;

  const { data: runRow } = await sb
    .from("trigger_runs")
    .insert({ job: "poll", started_at: startedAt.toISOString() })
    .select("id")
    .single();
  const runId = (runRow as { id: number } | null)?.id;

  try {
    const watchlist = await loadWatchlist(sb);
    if (watchlist.length === 0) {
      throw new Error("watchlist is empty — run `npm run seed` first");
    }

    // Prediction markets are discovered per sweep, not seeded, so exclude them
    // from the quote fetch — they are not Finnhub symbols.
    const quotable = watchlist.filter((w) => w.assetClass !== "prediction");
    const bySymbol = new Map(quotable.map((w) => [w.symbol, w]));

    const { quotes, apiCalls, rateLimitRemaining } = equitiesOpen
      ? await fetchQuotes(quotable.map((w) => w.symbol))
      : { quotes: [], apiCalls: 0, rateLimitRemaining: null };

    const ctx = await loadContext(sb, now);
    // One query per sweep, not per symbol. Falls back to the hand-set tiers if
    // there is no yield history yet.
    const model = await loadSalienceModel(sb, now);

    const fired: { symbol: string; score: number; eventId: string }[] = [];
    const errors: { symbol: string; error: string }[] = [];
    let candidates = 0;

    // Highest absolute move first, so when the daily cap bites it keeps the
    // biggest story rather than whichever symbol happened to sort first.
    const usable = quotes
      .filter((q) => q.observation !== null)
      .sort(
        (a, b) =>
          Math.abs(b.observation!.percentChange) -
          Math.abs(a.observation!.percentChange),
      );

    for (const q of quotes) {
      if (q.error) errors.push({ symbol: q.symbol, error: q.error });
    }

    for (const q of usable) {
      const w = bySymbol.get(q.symbol);
      if (!w) continue;
      const result = await evaluate(sb, q.observation!, w, ctx, {
        now,
        bypassMarketHours: force,
        model,
        allowExploration: true,
      });
      candidates += 1;
      if (result.eventId) {
        fired.push({
          symbol: result.symbol,
          score: result.scored.score,
          eventId: result.eventId,
        });
      }
    }

    // Prediction markets: keyless, 24/7, and the only political signal we get
    // as a number rather than as text needing interpretation.
    const predictions = await sweepPredictionMarkets(sb, ctx, now, {
      bypassMarketHours: true,
    });
    for (const f of predictions.fired) {
      fired.push({ symbol: f.symbol, score: f.score, eventId: f.eventId });
    }
    if (predictions.error) errors.push({ symbol: "polymarket", error: predictions.error });

    const durationMs = Date.now() - startedAt.getTime();
    if (runId) {
      await sb
        .from("trigger_runs")
        .update({
          finished_at: new Date().toISOString(),
          symbols_polled: quotable.length + predictions.evaluated,
          api_calls: apiCalls,
          candidates,
          fired: fired.length,
          rate_limit_remaining: rateLimitRemaining,
          duration_ms: durationMs,
          error: errors.length ? JSON.stringify(errors).slice(0, 2000) : null,
        })
        .eq("id", runId);
    }

    return Response.json({
      ok: true,
      equitiesOpen,
      symbolsPolled: quotable.length,
      apiCalls,
      rateLimitRemaining,
      candidates,
      predictions: {
        scanned: predictions.scanned,
        curated: predictions.curated,
        evaluated: predictions.evaluated,
      },
      fired,
      errors,
      durationMs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (runId) {
      await sb
        .from("trigger_runs")
        .update({ finished_at: new Date().toISOString(), error: message })
        .eq("id", runId);
    }
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
