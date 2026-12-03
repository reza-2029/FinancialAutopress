/**
 * FRED supplies authoritative macro LEVELS, pulled once a day — which matches
 * its own publish cadence, since these series update at most daily and with a
 * lag. It is never the thing that tells us something just happened.
 */
export const FRED_SERIES = [
  { id: "DFEDTARU", label: "Fed funds target (upper)" },
  { id: "CPIAUCSL", label: "CPI, all urban consumers" },
  { id: "UNRATE", label: "Unemployment rate" },
  { id: "DCOILWTICO", label: "WTI crude, spot" },
  { id: "DCOILBRENTEU", label: "Brent crude, spot" },
  { id: "VIXCLS", label: "CBOE VIX close" },
  { id: "DGS10", label: "10-year Treasury yield" },
] as const;

export interface MacroReading {
  seriesId: string;
  observedOn: string; // YYYY-MM-DD
  value: number;
}

interface FredResponse {
  observations?: { date: string; value: string }[];
}

export async function fetchSeries(
  seriesId: string,
  limit = 5,
): Promise<MacroReading[]> {
  const key = process.env.FRED_API_KEY;
  if (!key) throw new Error("FRED_API_KEY is not set");

  const url =
    `https://api.stlouisfed.org/fred/series/observations` +
    `?series_id=${encodeURIComponent(seriesId)}&api_key=${key}` +
    `&file_type=json&sort_order=desc&limit=${limit}`;

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`FRED ${seriesId}: http_${res.status}`);

  const json = (await res.json()) as FredResponse;

  return (json.observations ?? [])
    // FRED writes "." for a missing observation; dropping it matters because
    // Number(".") is NaN and would poison the stored level.
    .filter((o) => o.value !== "." && o.value !== "")
    .map((o) => ({
      seriesId,
      observedOn: o.date,
      value: Number(o.value),
    }))
    .filter((r) => Number.isFinite(r.value));
}
