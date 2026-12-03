/**
 * Threshold tuning. Run this BEFORE picking a score cut.
 *
 *   npm run backtest
 *
 * Reads the watchlist from Supabase when configured; otherwise falls back to a
 * representative sample so you can tune before the database exists.
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";
import { backtest, sweepThresholds } from "../lib/triggers/backtest";
import { loadConfig } from "../lib/triggers/config";
import type { WatchlistEntry } from "../lib/triggers/types";

const FALLBACK: WatchlistEntry[] = [
  { symbol: "NVDA", name: "NVIDIA", sector: "Semiconductors", assetClass: "equity", tier: 1, sigma20dPct: 3.5 },
  { symbol: "TSLA", name: "Tesla", sector: "Automotive", assetClass: "equity", tier: 1, sigma20dPct: 4.5 },
  { symbol: "AAPL", name: "Apple", sector: "Consumer Electronics", assetClass: "equity", tier: 1, sigma20dPct: 1.6 },
  { symbol: "KO", name: "Coca-Cola", sector: "Consumer Staples", assetClass: "equity", tier: 2, sigma20dPct: 0.9 },
  { symbol: "SPY", name: "S&P 500", sector: null, assetClass: "index", tier: 1, sigma20dPct: 0.9 },
  { symbol: "VIXY", name: "Volatility", sector: null, assetClass: "volatility", tier: 1, sigma20dPct: 5.0 },
  { symbol: "USO", name: "WTI Crude", sector: "Energy", assetClass: "commodity", tier: 1, sigma20dPct: 2.2 },
];

async function loadWatchlist(): Promise<{ list: WatchlistEntry[]; source: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { list: FALLBACK, source: "built-in sample (Supabase not configured)" };

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb
    .from("watchlist")
    .select("symbol, name, sector, asset_class, tier, sigma_20d_pct")
    .eq("active", true);

  if (error || !data || data.length === 0) {
    return { list: FALLBACK, source: "built-in sample (watchlist empty or unreachable)" };
  }

  return {
    source: `Supabase (${data.length} symbols)`,
    list: data.map((r) => ({
      symbol: r.symbol as string,
      name: r.name as string,
      sector: r.sector as string | null,
      assetClass: r.asset_class as WatchlistEntry["assetClass"],
      tier: r.tier as number,
      sigma20dPct: Number(r.sigma_20d_pct),
    })),
  };
}

async function main() {
  const { list, source } = await loadWatchlist();
  const cfg = loadConfig();
  const sessions = 250;

  console.log(`\nWatchlist: ${source}`);
  console.log(`Simulating ${sessions} sessions (~1 trading year) over seeded volatilities.\n`);

  const sweep = sweepThresholds(list, [40, 45, 50, 55, 60, 65, 70, 75, 80], { sessions });

  console.log("  threshold   stories/week");
  console.log("  ---------   ------------");
  for (const row of sweep) {
    const marker = row.threshold === cfg.scoreThreshold ? "  <- current" : "";
    console.log(
      `  ${String(row.threshold).padStart(9)}   ${String(row.firedPerWeek).padStart(12)}${marker}`,
    );
  }

  const current = backtest(list, { sessions, config: cfg });

  console.log(`\nAt the current cut of ${cfg.scoreThreshold}:`);
  console.log(`  ${current.fired} stories over ${sessions} sessions = ${current.firedPerWeek}/week\n`);

  console.log("Why candidates were rejected:");
  const total = Object.values(current.suppressionTally).reduce((a, b) => a + b, 0);
  for (const [reason, n] of Object.entries(current.suppressionTally).sort((a, b) => b[1] - a[1])) {
    const pct = ((n / total) * 100).toFixed(1);
    console.log(`  ${reason.padEnd(18)} ${String(n).padStart(6)}  ${pct.padStart(5)}%`);
  }

  const top = Object.entries(current.bySymbol).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (top.length) {
    console.log("\nMost-covered symbols:");
    for (const [symbol, n] of top) console.log(`  ${symbol.padEnd(6)} ${n}`);
  }

  console.log(
    "\nAim for 2-5 stories/week. Much more and the paper is noise; " +
      "much less and it has nothing to publish.\n",
  );
}

main();
