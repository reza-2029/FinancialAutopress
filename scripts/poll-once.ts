/**
 * Runs one poll locally against real Finnhub data, bypassing HTTP and the cron
 * secret. Use this to verify the Finnhub key, the watchlist and the rate-limit
 * headroom before wiring up pg_cron.
 *
 *   npm run poll           # respects market hours
 *   npm run poll -- --force  # poll anyway (quotes will be a stale close)
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";
import { loadSalienceModel } from "../lib/learning/store";
import { loadContext } from "../lib/triggers/context";
import { sweepPredictionMarkets } from "../lib/triggers/predictions";
import { fetchQuotes } from "../lib/triggers/finnhub";
import { isMarketHours } from "../lib/triggers/market-hours";
import { evaluate } from "../lib/triggers/pipeline";
import { loadWatchlist } from "../lib/triggers/watchlist";

async function main() {
  const force = process.argv.includes("--force");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.");
    process.exit(1);
  }

  const now = new Date();
  const equitiesOpen = force || isMarketHours(now);
  if (!equitiesOpen) {
    console.log("Equity market closed — skipping quotes (every one would be a stale close).");
    console.log("Prediction markets trade 24/7, so those are swept anyway. --force to poll quotes too.\n");
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const watchlist = await loadWatchlist(sb);
  if (watchlist.length === 0) {
    console.error("Watchlist is empty. Run `npm run seed` first.");
    process.exit(1);
  }

  const quotable = watchlist.filter((w) => w.assetClass !== "prediction");
  const t0 = Date.now();

  const { quotes, apiCalls, rateLimitRemaining } = equitiesOpen
    ? await fetchQuotes(quotable.map((w) => w.symbol))
    : { quotes: [], apiCalls: 0, rateLimitRemaining: null };

  if (equitiesOpen) {
    console.log(`Polling ${quotable.length} symbols...`);
    console.log(
      `${apiCalls} API calls in ${Date.now() - t0}ms. ` +
        `Rate limit remaining: ${rateLimitRemaining ?? "header absent"}`,
    );
  }

  const failed = quotes.filter((q) => q.error);
  if (failed.length) {
    console.log(`\n${failed.length} failed:`);
    for (const q of failed) console.log(`  ${q.symbol.padEnd(6)} ${q.error}`);
  }

  const bySymbol = new Map(quotable.map((w) => [w.symbol, w]));
  const ctx = await loadContext(sb, now);
  const model = await loadSalienceModel(sb, now);
  console.log(
    `\nLearner: ${model.effectiveN} effective observations ` +
      `(${model.explorationN} exploratory), global mean yield ${model.globalMean}`,
  );

  const usable = quotes
    .filter((q) => q.observation)
    .sort(
      (a, b) =>
        Math.abs(b.observation!.percentChange) - Math.abs(a.observation!.percentChange),
    );

  console.log("\n  symbol   move     sigma   score   outcome");
  console.log("  ------   ------   -----   -----   -------");

  for (const q of usable) {
    const w = bySymbol.get(q.symbol);
    if (!w) continue;
    const r = await evaluate(sb, q.observation!, w, ctx, {
      now,
      bypassMarketHours: force,
      model,
      allowExploration: true,
    });
    const move = `${q.observation!.percentChange >= 0 ? "+" : ""}${q.observation!.percentChange.toFixed(2)}%`;
    const outcome = r.eventId ? `FIRED ${r.eventId.slice(0, 8)}` : (r.suppression.reason ?? "");
    console.log(
      `  ${w.symbol.padEnd(6)}   ${move.padStart(6)}   ${String(r.scored.sigma).padStart(5)}   ${String(r.scored.score).padStart(5)}   ${outcome}`,
    );
  }

  // --- prediction markets: keyless, 24/7 ---------------------------------
  console.log("\nSweeping prediction markets (Polymarket, no key needed)...");
  const pm = await sweepPredictionMarkets(sb, ctx, now, { bypassMarketHours: true });

  if (pm.error) {
    console.log(`  error: ${pm.error}`);
  } else {
    console.log(
      `  scanned ${pm.scanned} open markets -> ${pm.curated} finance-relevant and liquid -> ${pm.evaluated} evaluated`,
    );
    if (pm.fired.length === 0) {
      console.log("  nothing fired (expected on a first run: no baseline to diff against yet)");
    }
    for (const f of pm.fired) {
      console.log(`  FIRED  score ${f.score}  ${f.question.slice(0, 70)}`);
    }
  }
}

main();
