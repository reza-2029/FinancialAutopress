import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssetClass, WatchlistEntry } from "./types";

interface Row {
  symbol: string;
  name: string;
  sector: string | null;
  asset_class: string;
  tier: number;
  sigma_20d_pct: number;
}

const toEntry = (r: Row): WatchlistEntry => ({
  symbol: r.symbol,
  name: r.name,
  sector: r.sector,
  assetClass: r.asset_class as AssetClass,
  tier: r.tier,
  sigma20dPct: Number(r.sigma_20d_pct),
});

export async function loadWatchlist(sb: SupabaseClient): Promise<WatchlistEntry[]> {
  const { data, error } = await sb
    .from("watchlist")
    .select("symbol, name, sector, asset_class, tier, sigma_20d_pct")
    .eq("active", true)
    .order("tier", { ascending: true });

  if (error) throw new Error(`watchlist query: ${error.message}`);
  return ((data ?? []) as Row[]).map(toEntry);
}

export async function loadSymbol(
  sb: SupabaseClient,
  symbol: string,
): Promise<WatchlistEntry | null> {
  const { data, error } = await sb
    .from("watchlist")
    .select("symbol, name, sector, asset_class, tier, sigma_20d_pct")
    .eq("symbol", symbol.toUpperCase())
    .maybeSingle();

  if (error) throw new Error(`watchlist query: ${error.message}`);
  return data ? toEntry(data as Row) : null;
}
