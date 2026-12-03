/**
 * Seeds the watchlist.
 *
 * The sigma values here are NOT placeholders — they are what the scorer runs on
 * for the first two weeks, because the nightly recompute needs ~10 sessions of
 * daily closes before it will touch them. Get these roughly right or everything
 * mis-scores: too low and every wobble looks like news, too high and nothing
 * ever fires. They are typical absolute daily moves, in percent.
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";

type Row = {
  symbol: string;
  name: string;
  sector: string | null;
  asset_class: "equity" | "index" | "volatility" | "commodity";
  tier: number;
  sigma_20d_pct: number;
};

const eq = (
  symbol: string,
  name: string,
  sector: string,
  tier: number,
  sigma: number,
): Row => ({ symbol, name, sector, asset_class: "equity", tier, sigma_20d_pct: sigma });

const WATCHLIST: Row[] = [
  // --- Tier 1: mega-caps with genuine retail attention -------------------
  eq("NVDA", "NVIDIA", "Semiconductors", 1, 3.5),
  eq("TSLA", "Tesla", "Automotive", 1, 4.5),
  eq("AAPL", "Apple", "Consumer Electronics", 1, 1.6),
  eq("AMZN", "Amazon", "E-commerce", 1, 2.0),
  eq("MSFT", "Microsoft", "Software", 1, 1.5),
  eq("GOOGL", "Alphabet", "Internet", 1, 1.9),
  eq("META", "Meta Platforms", "Internet", 1, 2.4),
  eq("AMD", "AMD", "Semiconductors", 1, 3.5),
  eq("PLTR", "Palantir", "Software", 1, 4.5),
  eq("COIN", "Coinbase", "Crypto", 1, 5.5),
  eq("GME", "GameStop", "Retail", 1, 6.0),

  // --- Proxies: these make index/volatility/commodity one code path ------
  // Liquid ETFs, because index and futures symbols are often absent or
  // paywalled on free tiers. Good enough to DETECT a move; quote the
  // authoritative level from FRED in the article body.
  { symbol: "SPY", name: "S&P 500", sector: null, asset_class: "index", tier: 1, sigma_20d_pct: 0.9 },
  { symbol: "VIXY", name: "Volatility", sector: null, asset_class: "volatility", tier: 1, sigma_20d_pct: 5.0 },
  { symbol: "USO", name: "WTI Crude", sector: "Energy", asset_class: "commodity", tier: 1, sigma_20d_pct: 2.2 },
  { symbol: "BNO", name: "Brent Crude", sector: "Energy", asset_class: "commodity", tier: 2, sigma_20d_pct: 2.0 },
  { symbol: "GLD", name: "Gold", sector: null, asset_class: "commodity", tier: 2, sigma_20d_pct: 0.9 },

  // --- Tier 2: recognisable large caps, for sector breadth ---------------
  eq("JPM", "JPMorgan Chase", "Banking", 2, 1.5),
  eq("BAC", "Bank of America", "Banking", 2, 1.8),
  eq("WMT", "Walmart", "Retail", 2, 1.3),
  eq("COST", "Costco", "Retail", 2, 1.3),
  eq("KO", "Coca-Cola", "Consumer Staples", 2, 0.9),
  eq("PEP", "PepsiCo", "Consumer Staples", 2, 1.0),
  eq("XOM", "Exxon Mobil", "Energy", 2, 1.6),
  eq("CVX", "Chevron", "Energy", 2, 1.5),
  eq("JNJ", "Johnson & Johnson", "Healthcare", 2, 1.0),
  eq("PFE", "Pfizer", "Healthcare", 2, 1.6),
  eq("UNH", "UnitedHealth", "Healthcare", 2, 1.9),
  eq("DIS", "Disney", "Media", 2, 1.9),
  eq("NFLX", "Netflix", "Media", 2, 2.6),
  eq("BA", "Boeing", "Aerospace", 2, 2.4),
  eq("CAT", "Caterpillar", "Industrials", 2, 1.7),
  eq("HD", "Home Depot", "Retail", 2, 1.5),
  eq("MCD", "McDonald's", "Restaurants", 2, 1.0),
  eq("NKE", "Nike", "Apparel", 2, 1.9),
  eq("SBUX", "Starbucks", "Restaurants", 2, 1.6),
  eq("INTC", "Intel", "Semiconductors", 2, 3.0),
  eq("MU", "Micron", "Semiconductors", 2, 3.3),
  eq("UBER", "Uber", "Transport", 2, 2.4),
  eq("ABNB", "Airbnb", "Travel", 2, 2.4),
  eq("SOFI", "SoFi", "Fintech", 2, 4.0),
  eq("RIVN", "Rivian", "Automotive", 2, 4.5),
];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error(
      "Missing Supabase config. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "SUPABASE_SECRET_KEY in .env.local, then re-run.",
    );
    process.exit(1);
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { error } = await sb.from("watchlist").upsert(WATCHLIST, { onConflict: "symbol" });
  if (error) {
    console.error(`Seed failed: ${error.message}`);
    process.exit(1);
  }

  const tier1 = WATCHLIST.filter((w) => w.tier === 1).length;
  console.log(`Seeded ${WATCHLIST.length} symbols (${tier1} tier-1).`);
  console.log(
    `Classes: ${["equity", "index", "volatility", "commodity"]
      .map((c) => `${c}=${WATCHLIST.filter((w) => w.asset_class === c).length}`)
      .join(" ")}`,
  );
}

main();
